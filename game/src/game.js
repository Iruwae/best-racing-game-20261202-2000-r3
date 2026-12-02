// game.js — Lumen Night GP: arcade F1 physics on the spline, chase camera,
// race states (countdown -> racing -> finished), HUD + minimap updates.
// All original, hand-written.
(function (global) {
  'use strict';
  var T = global.TRACK;
  var M = global.M3;

  var TOP_SPEED = 312;      // km/h
  var LOOP_LEN = 1180;      // metres, approx. loop length
  var GEARS = [0, 55, 95, 135, 175, 215, 255, 290, 312];

  var state = {
    mode: 'countdown',      // countdown | racing | finished
    s: 0, lat: 0, speed: 0, heading: 0,
    lap: 1, total: 0, time: 0,
    steer: 0, throttle: 0, brake: 0,
    gear: 1, fuel: 78, ers: 54, drs: false,
    pos: 2, sector: 2,
    countdownT: 3.2,
    finished: false,
    skids: [],
    rivals: null,
    offTrack: false,
    shotMode: false
  };

  function cornerLimit(curve) {
    var c = Math.abs(curve);
    if (c < 0.004) return TOP_SPEED;
    if (c < 0.012) return 235;
    if (c < 0.025) return 175;
    return 118;
  }

  function reset(shot) {
    state.s = 0; state.lat = 0; state.speed = 0;
    state.lap = 1; state.total = 0; state.time = 0;
    state.gear = 1; state.fuel = 78; state.ers = 54; state.drs = false;
    state.pos = 2; state.sector = 2; state.finished = false;
    state.skids = []; state.offTrack = false;
    state.mode = shot ? 'racing' : 'countdown';
    state.countdownT = 3.2;
    state.rivals = global.RIVALS.makeRivals();
    var p = T.sampleAt(0);
    state.heading = Math.atan2(p.tx, p.tz);
  }

  // Chase camera — LOW and CLOSE behind the red F1, like the reference:
  // the rear wing fills the lower centre, rivals visible ahead on the road.
  function makeChaseCamera() {
    var p = T.sampleAt(state.s);
    var fwd = [p.tx, 0, p.tz];
    var px = state.pos3 ? state.pos3[0] : p.x;
    var py = state.pos3 ? state.pos3[1] : p.y;
    var pz = state.pos3 ? state.pos3[2] : p.z;
    var head = state.heading;
    var fx = Math.sin(head), fz = Math.cos(head);
    var eye = [px - fx * 6.8, py + 2.7, pz - fz * 6.8];
    var target = [px + fx * 15, py + 0.5, pz + fz * 15];
    var cam = M.makeCamera(eye, target, [0, 1, 0], 68 * Math.PI / 180, 1280 / 720, 1280, 720);
    cam._fwd = M.vnorm(M.vsub(target, eye));
    return cam;
  }

  // One physics step (dt seconds).
  function step(dt) {
    if (state.mode === 'countdown') {
      state.countdownT -= dt;
      if (state.countdownT <= 0) { state.mode = 'racing'; }
      return;
    }
    if (state.mode === 'finished') return;

    var p = T.sampleAt(state.s);
    var look = T.sampleAt(state.s + 0.006);
    var limit = cornerLimit(look.curve);

    // throttle / brake
    var target = limit;
    if (state.throttle > 0) {
      state.speed = Math.min(target, state.speed + 58 * dt * state.throttle);
    } else if (state.brake > 0) {
      state.speed = Math.max(0, state.speed - 165 * dt * state.brake);
    } else {
      state.speed = Math.max(0, state.speed - 14 * dt); // coast drag
    }
    if (state.speed > limit) state.speed = Math.max(limit, state.speed - 120 * dt);

    // steering: lateral movement + visual yaw
    var steerRate = 6.5 * (1 - Math.min(0.55, state.speed / TOP_SPEED * 0.55));
    state.lat += state.steer * steerRate * dt * (state.speed > 5 ? 1 : 0);
    state.lat = Math.max(-T.ROAD_HALF - 2.5, Math.min(T.ROAD_HALF + 2.5, state.lat));

    // off-track: deep runoff caps the speed hard (60 km/h) but the car can
    // still drive — a car that runs wide must be able to steer back on.
    state.offTrack = Math.abs(state.lat) > T.ROAD_HALF + 0.4;
    if (state.offTrack && state.speed > 60) {
      state.speed = Math.max(60, state.speed - 120 * dt);
    }

    // advance
    var prevS = state.s;
    state.s += (state.speed / 3.6) * dt / LOOP_LEN;
    if (state.s >= 1) {
      state.s -= 1;
      state.lap += 1;
      if (state.lap > 3) { state.lap = 3; state.mode = 'finished'; state.finished = true; }
    }
    state.time += dt;
    state.total = state.lap + state.s;
    state.sector = T.sectorAt(state.s);

    // heading: track tangent + steering yaw
    var q = T.sampleAt(state.s);
    state.heading = Math.atan2(q.tx, q.tz) + state.steer * 0.14 * Math.min(1, state.speed / 120);
    state.pos3 = T.posAt(state.s, state.lat);

    // gear from speed
    var g = 1;
    for (var i = 1; i < GEARS.length; i++) if (state.speed >= GEARS[i]) g = i + 1;
    state.gear = Math.min(8, g);
    // fuel + ERS drift
    state.fuel = Math.max(0, state.fuel - dt * 0.11);
    state.ers = Math.max(0, Math.min(100, state.ers + (state.throttle > 0 ? -dt * 0.5 : dt * 1.1)));
    state.drs = Math.abs(q.curve) < 0.004 && state.speed > 180;

    // rivals + positions
    global.RIVALS.update(state.rivals, dt, state.total);
    var rank = global.RIVALS.positions(state.total, state.rivals);
    state.pos = rank.player;

    // skid marks when braking hard or steering hard at speed
    if ((state.brake > 0.6 && state.speed > 80) || (Math.abs(state.steer) > 0.8 && state.speed > 150)) {
      var back = [Math.sin(state.heading), 0, Math.cos(state.heading)];
      var side = [Math.cos(state.heading), 0, -Math.sin(state.heading)];
      for (var w = -1; w <= 1; w += 2) {
        var wp = [
          state.pos3[0] - back[0] * 1.85 + side[0] * w * 0.95,
          state.pos3[1], state.pos3[2] - back[2] * 1.85 + side[2] * w * 0.95
        ];
        state.skids.push({ p: wp, q: [wp[0] - back[0] * 1.2, wp[1], wp[2] - back[2] * 1.2], rx: back[0], rz: back[2] });
      }
      if (state.skids.length > 60) state.skids.splice(0, state.skids.length - 60);
    }
  }

  global.GAME = {
    state: state, reset: reset, step: step,
    makeChaseCamera: makeChaseCamera, TOP_SPEED: TOP_SPEED
  };
})(window);

// game.js (part 2) — HUD updates in the reference layout, and the minimap.
// Top-left: LAP + TIME + POS. Top-centre: SECTOR. Top-right: minimap with N
// and the P2 tag. Bottom-left: giant speed + gear. Bottom-centre: tyres,
// fuel, DRS. Bottom-right: DRS / ERS readout.
(function (global) {
  'use strict';
  var T = global.TRACK;

  function el(id) { return document.getElementById(id); }
  function fmtTime(t) {
    var m = Math.floor(t / 60), s = t - m * 60;
    var ss = s.toFixed(3);
    if (ss.length < 6) ss = '0' + ss;
    return (m < 10 ? '0' : '') + m + ':' + ss;
  }

  function updateHUD() {
    var st = global.GAME.state;
    var lap = el('hudLap'), time = el('hudTime'), pos = el('hudPos'),
        posArrow = el('hudPosArrow'), sector = el('hudSector'),
        speed = el('hudSpeed'), gear = el('hudGear'),
        fuel = el('hudFuelFill'), fuelTx = el('hudFuelText'),
        drs = el('hudDrs'), ers = el('hudErs');
    if (lap) lap.textContent = 'LAP ' + st.lap + '/3';
    if (time) time.textContent = fmtTime(st.time);
    if (pos) pos.textContent = st.pos + '/4';
    if (posArrow) {
      posArrow.textContent = st.pos <= 2 ? '▲' : '▼';
      posArrow.style.color = st.pos <= 2 ? '#37d67a' : '#ff5a4d';
    }
    if (sector) sector.textContent = 'SECTOR ' + st.sector;
    if (speed) speed.textContent = Math.round(st.speed);
    if (gear) gear.textContent = st.gear;
    if (fuel) fuel.style.width = Math.round(st.fuel) + '%';
    if (fuelTx) fuelTx.textContent = Math.round(st.fuel) + '%';
    if (drs) {
      drs.textContent = st.drs ? 'DRS READY' : 'DRS';
      drs.className = 'drs ' + (st.drs ? 'on' : 'off');
    }
    if (ers) ers.textContent = 'ERS: ' + Math.round(st.ers) + '%';
    var cd = el('countdown');
    if (cd) {
      if (st.mode === 'countdown') {
        var n = Math.ceil(st.countdownT);
        cd.textContent = n > 0 ? String(n) : 'GO!';
        cd.style.display = 'block';
      } else if (st.shotMode && st.shotCountdown) {
        cd.textContent = String(st.shotCountdown);
        cd.style.display = 'block';
      } else cd.style.display = 'none';
    }
    var fin = el('finishPanel');
    if (fin) fin.style.display = (st.mode === 'finished') ? 'block' : 'none';
    if (fin && st.mode === 'finished') {
      var ft = el('finishText');
      if (ft) ft.textContent = 'P' + st.pos + ' — ' + fmtTime(st.time);
    }
    var off = el('offTrack');
    if (off) off.style.display = (st.offTrack && !st.shotMode) ? 'block' : 'none';
    drawMinimap();
  }

  // Minimap: track outline + car dots + P2 tag + N marker.
  function drawMinimap() {
    var cv = el('minimap');
    if (!cv) return;
    var ctx = cv.getContext('2d');
    var W = cv.width, H = cv.height;
    ctx.clearRect(0, 0, W, H);
    var S = T.SAMPLES;
    var minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    for (var i = 0; i < S.length; i++) {
      if (S[i].x < minX) minX = S[i].x;
      if (S[i].x > maxX) maxX = S[i].x;
      if (S[i].z < minZ) minZ = S[i].z;
      if (S[i].z > maxZ) maxZ = S[i].z;
    }
    var sc = Math.min((W - 36) / (maxX - minX), (H - 36) / (maxZ - minZ));
    function map(x, z) {
      return [18 + (x - minX) * sc, 18 + (z - minZ) * sc];
    }
    // track outline (double line: dark base + bright centre)
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (var j = 0; j <= S.length; j++) {
      var p = map(S[j % S.length].x, S[j % S.length].z);
      if (j === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]);
    }
    ctx.closePath();
    ctx.strokeStyle = '#1c2b45';
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.strokeStyle = '#8fd8ff';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    // start line tick
    var sp = map(S[0].x, S[0].z);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(sp[0] - 5, sp[1]);
    ctx.lineTo(sp[0] + 5, sp[1]);
    ctx.stroke();
    // car dots
    var st = global.GAME.state;
    function dot(s, lat, color, r, label) {
      var wp = T.posAt(s, lat);
      var dp = map(wp[0], wp[2]);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(dp[0], dp[1], r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#060a14';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      if (label) {
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 13px Arial, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(label, dp[0] + 8, dp[1] + 5);
      }
    }
    if (st.rivals) {
      for (var k = 0; k < st.rivals.length; k++) {
        var rv = st.rivals[k];
        dot(rv.s, rv.lat, rv.def.color, 5);
      }
    }
    dot(st.s, st.lat, '#e10600', 6, 'P' + st.pos);
  }

  global.GAME.updateHUD = updateHUD;
  global.GAME.drawMinimap = drawMinimap;
  global.GAME.fmtTime = fmtTime;
})(window);

// game.js (part 3) — input, the main loop, and the frame assembly:
// chase camera + player/rival render state -> RENDER.renderScene.
(function (global) {
  'use strict';
  var T = global.TRACK;

  var keys = {};
  var touch = { left: false, right: false, gas: false, brake: false };
  var lastT = 0;
  var canvas = null, ctx = null;

  function bindInput() {
    window.addEventListener('keydown', function (e) {
      keys[e.key.toLowerCase()] = true;
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].indexOf(e.key.toLowerCase()) >= 0) e.preventDefault();
    });
    window.addEventListener('keyup', function (e) { keys[e.key.toLowerCase()] = false; });
    var map = { btnLeft: 'left', btnRight: 'right', btnGas: 'gas', btnBrake: 'brake' };
    Object.keys(map).forEach(function (id) {
      var b = document.getElementById(id);
      if (!b) return;
      var k = map[id];
      b.addEventListener('pointerdown', function (e) { e.preventDefault(); touch[k] = true; });
      b.addEventListener('pointerup', function () { touch[k] = false; });
      b.addEventListener('pointerleave', function () { touch[k] = false; });
    });
  }

  function readInput() {
    var st = global.GAME.state;
    var left = keys['arrowleft'] || keys['a'] || touch.left;
    var right = keys['arrowright'] || keys['d'] || touch.right;
    st.steer = (left ? -1 : 0) + (right ? 1 : 0);
    st.throttle = (keys['arrowup'] || keys['w'] || touch.gas) ? 1 : 0;
    st.brake = (keys['arrowdown'] || keys['s'] || touch.brake) ? 1 : 0;
    // auto-throttle after the countdown so the race always runs (demo-friendly)
    if (st.mode === 'racing' && !st.throttle && !st.brake && !st.shotMode) st.throttle = 0.85;
  }

  function renderFrame() {
    var st = global.GAME.state;
    var cam = global.GAME.makeChaseCamera();
    var player = {
      color: '#e10600', dark: '#3d0505', number: '16',
      pos: st.pos3 || T.posAt(st.s, st.lat),
      heading: st.heading, speedKmh: st.speed
    };
    var rivals = [];
    if (st.rivals) {
      for (var i = 0; i < st.rivals.length; i++) {
        var rv = st.rivals[i];
        rivals.push({
          color: rv.def.color, dark: rv.def.dark, number: rv.def.number,
          pos: rv.pos, heading: rv.heading, speedKmh: rv.speed
        });
      }
    }
    global.RENDER.renderScene(ctx, cam, {
      player: player, rivals: rivals,
      skids: st.skids, speedKmh: st.speed,
      time: st.time
    });
    global.GAME.updateHUD();
  }

  function loop(t) {
    var dt = Math.min(0.05, (t - lastT) / 1000 || 0.016);
    lastT = t;
    readInput();
    global.GAME.step(dt);
    renderFrame();
    if (!global.GAME.state.shotMode) requestAnimationFrame(loop);
  }

  function start() {
    canvas = document.getElementById('game');
    ctx = canvas.getContext('2d');
    global.GAME.reset(false);
    bindInput();
    // first frame immediately so the page is never blank
    renderFrame();
    requestAnimationFrame(loop);
  }

  // Frozen shot rendering (used by shots.js): one deterministic frame, no loop.
  function renderOnce() {
    if (!canvas) {
      canvas = document.getElementById('game');
      ctx = canvas.getContext('2d');
    }
    renderFrame();
  }

  global.GAME.start = start;
  global.GAME.renderOnce = renderOnce;
  global.GAME.bindInput = bindInput;
})(window);
