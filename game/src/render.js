// render.js — software 3D renderer: perspective projection, painter's sort,
// night floodlights, wet-road planar reflections, spray and rain.
// All original, hand-written. No libraries.
(function (global) {
  'use strict';
  var M = global.M3;
  var CU = global.ColorUtil;

  var W = 1280, H = 720;

  // ---------- quad helpers ----------
  // Project 4 world points; returns screen points or null if fully behind.
  function projectQuad(cam, pts) {
    var sp = [];
    for (var i = 0; i < 4; i++) {
      var p = M.projectLoose(cam, pts[i]);
      if (!p) return null;
      sp.push(p);
    }
    return sp;
  }
  // Average eye-depth of a quad (for painter sorting).
  function quadDepth(cam, pts) {
    var d = 0;
    for (var i = 0; i < 4; i++) d += M.eyeDepth(cam, pts[i]);
    return d / 4;
  }
  function fillQuad(ctx, sp, color, alpha) {
    ctx.globalAlpha = (alpha === undefined ? 1 : alpha);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(sp[0].x, sp[0].y);
    for (var i = 1; i < 4; i++) ctx.lineTo(sp[i].x, sp[i].y);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  // A quad from two 3D points (a segment) with a width in world units,
  // laid flat on the ground plane at height y.
  function groundStrip(a, b, halfW, y) {
    var dx = b[0] - a[0], dz = b[2] - a[2];
    var l = Math.sqrt(dx * dx + dz * dz) || 1;
    var nx = -dz / l * halfW, nz = dx / l * halfW;
    return [
      [a[0] + nx, y, a[2] + nz], [b[0] + nx, y, b[2] + nz],
      [b[0] - nx, y, b[2] - nz], [a[0] - nx, y, a[2] - nz]
    ];
  }

  // ---------- sky: deep night gradient, stars, low city glow ----------
  var STARS = [];
  (function () {
    var r = global.TRACK.rng(77);
    for (var i = 0; i < 130; i++) {
      STARS.push({ x: r(), y: r() * 0.42, s: 0.4 + r() * 1.3, a: 0.25 + r() * 0.6 });
    }
  })();

  function drawSky(ctx, cam) {
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#05070f');
    g.addColorStop(0.35, '#0a1024');
    g.addColorStop(0.62, '#141a38');
    g.addColorStop(0.8, '#2a2148');
    g.addColorStop(1, '#3a2a52');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // stars
    for (var i = 0; i < STARS.length; i++) {
      var s = STARS[i];
      ctx.globalAlpha = s.a;
      ctx.fillStyle = '#cfe0ff';
      ctx.fillRect(s.x * W, s.y * H, s.s, s.s);
    }
    ctx.globalAlpha = 1;
    // warm city glow hugging the horizon
    var hg = ctx.createLinearGradient(0, H * 0.55, 0, H * 0.8);
    hg.addColorStop(0, 'rgba(255,170,80,0)');
    hg.addColorStop(1, 'rgba(255,170,80,0.10)');
    ctx.fillStyle = hg;
    ctx.fillRect(0, H * 0.55, W, H * 0.25);
  }

  global.RENDER = {
    W: W, H: H,
    projectQuad: projectQuad, quadDepth: quadDepth, fillQuad: fillQuad,
    groundStrip: groundStrip, drawSky: drawSky
  };
})(window);

// render.js (part 2) — skyline towers with lit windows, floodlight poles with
// glow heads + light cones + pools of light, and the glowing barriers.
(function (global) {
  'use strict';
  var M = global.M3;
  var R = global.RENDER;
  var T = global.TRACK;

  // Push a world quad into items with its painter depth.
  function pushItem(items, cam, pts, color, alpha, glow) {
    var d = 0, ok = false;
    for (var i = 0; i < 4; i++) {
      var p = M.projectLoose(cam, pts[i]);
      if (p) { ok = true; d += p.depth; }
    }
    if (!ok) return;
    items.push({ p: pts, color: color, alpha: (alpha === undefined ? 1 : alpha), glow: !!glow, depth: d / 4, layer: 0 });
  }

  // ---------- buildings: dark boxes, lit windows on the faces ----------
  function collectBuildings(items, cam) {
    var list = T.BUILDINGS;
    for (var i = 0; i < list.length; i++) {
      var b = list[i];
      var hw = b.w / 2, hd = b.d / 2, h = b.h;
      var corners = [
        [b.x - hw, 0, b.z - hd], [b.x + hw, 0, b.z - hd],
        [b.x + hw, 0, b.z + hd], [b.x - hw, 0, b.z + hd]
      ];
      // face toward the camera: pick the two faces whose outward normal
      // faces the camera eye (dot(normal, eye - faceCentre) > 0).
      var faces = [
        { pts: [corners[0], corners[1], [b.x + hw, h, b.z - hd], [b.x - hw, h, b.z - hd]], n: [0, 0, -1], u: [1, 0, 0], w: b.w },
        { pts: [corners[1], corners[2], [b.x + hw, h, b.z + hd], [b.x + hw, h, b.z - hd]], n: [1, 0, 0], u: [0, 0, 1], w: b.d },
        { pts: [corners[2], corners[3], [b.x - hw, h, b.z + hd], [b.x - hw, h, b.z - hd]], n: [0, 0, 1], u: [-1, 0, 0], w: b.w },
        { pts: [corners[3], corners[0], [b.x - hw, h, b.z - hd], [b.x - hw, h, b.z + hd]], n: [-1, 0, 0], u: [0, 0, -1], w: b.d }
      ];
      for (var f = 0; f < faces.length; f++) {
        var fc = faces[f];
        var cen = [(fc.pts[0][0] + fc.pts[2][0]) / 2, h / 2, (fc.pts[0][2] + fc.pts[2][2]) / 2];
        var toEye = M.vsub(cam.eye, cen);
        if (M.vdot(fc.n, toEye) <= 0) continue; // back face
        // facade: dark blue-grey, light enough to read as a tower silhouette
        pushItem(items, cam, fc.pts, '#141b30', 1);
      // lit windows on this face (skipped when the tower is very close to
      // the camera — near windows project huge and read as floating panels)
      var bDist = M.eyeDepth(cam, [b.x, h / 2, b.z]);
      var showWins = bDist > 30;
      if (showWins) {
        for (var k = 0; k < b.wins.length; k++) {
          var wn = b.wins[k];
          var wx = cen[0] + fc.u[0] * (wn.u - 0.5) * fc.w;
          var wz = cen[2] + fc.u[2] * (wn.u - 0.5) * fc.w;
          var wy = wn.v * h;
          var wo = 1.2, ho = 1.7;
          // small quad on the facade plane (offset slightly outward)
          var ox = fc.n[0] * 0.15, oz = fc.n[2] * 0.15;
          var ux = fc.u[0] * wo / 2, uz = fc.u[2] * wo / 2;
          var quad = [
            [wx - ux + ox, wy - ho / 2, wz - uz + oz],
            [wx + ux + ox, wy - ho / 2, wz + uz + oz],
            [wx + ux + ox, wy + ho / 2, wz + uz + oz],
            [wx - ux + ox, wy + ho / 2, wz - uz + oz]
          ];
          pushItem(items, cam, quad, wn.warm ? '#ffca6a' : '#9fd8ff', 0.95, true);
        }
      }
      // (no roof cap: from a low chase cam it projects as a detached white slab)
    }
  }
  }

  // ---------- floodlights: pole, bright head, cone, pool of light ----------
  // Screen-space glow spots are collected separately (drawn after 3D pass).
  function collectLights(items, cam, glows) {
    var list = T.LIGHTS;
    for (var i = 0; i < list.length; i++) {
      var L = list[i];
      var base = [L.x, L.y, L.z];
      var top = [L.x, L.y + L.height, L.z];
      // pole: thin vertical quad facing the camera (billboarded around Y)
      var toCam = M.vsub(cam.eye, base);
      var fwd = M.vnorm([toCam[0], 0, toCam[2]]);
      var rx = -fwd[2], rz = fwd[0];
      var pw = 0.12;
      pushItem(items, cam, [
        [base[0] - rx * pw, base[1], base[2] - rz * pw],
        [base[0] + rx * pw, base[1], base[2] + rz * pw],
        [top[0] + rx * pw, top[1], top[2] + rz * pw],
        [top[0] - rx * pw, top[1], top[2] - rz * pw]
      ], '#10141f', 1);
      // head: bright warm quad (billboarded)
      var hw = 1.1;
      pushItem(items, cam, [
        [top[0] - rx * hw, top[1] - 0.5, top[2] - rz * hw],
        [top[0] + rx * hw, top[1] - 0.5, top[2] + rz * hw],
        [top[0] + rx * hw, top[1] + 0.5, top[2] + rz * hw],
        [top[0] - rx * hw, top[1] + 0.5, top[2] - rz * hw]
      ], '#fff2c0', 1, true);
      // screen-space glow halo at the head
      var sp = M.project(cam, top);
      if (sp) glows.push({ x: sp.x, y: sp.y, r: 90, color: '255,220,140', a: 0.5, depth: sp.depth });
      // light cone: translucent triangle fan from head down to the road
      var road = T.posAt(L.s, -L.side * (T.ROAD_HALF - 1));
      var cone = [
        [top[0], top[1], top[2]],
        [road[0] - rx * 7, road[1] + 0.1, road[2] - rz * 7],
        [road[0] + rx * 7, road[1] + 0.1, road[2] + rz * 7]
      ];
      // quad-ify the triangle (duplicate last point)
      pushItem(items, cam, [cone[0], cone[1], cone[2], cone[2]], 'rgba(255,220,150,0.02)', 0.02);
      // pool of light on the asphalt under the lamp
      var pool = R.groundStrip(
        [road[0] - rx * 0, road[1], road[2]], [road[0], road[1], road[2]], 0, 0
      );
      pushItem(items, cam, R.groundStrip(
        T.posAt(L.s - 0.004, -L.side * 2), T.posAt(L.s + 0.004, -L.side * 2), 6, road[1] + 0.05
      ), 'rgba(255,205,120,0.10)', 0.10);
    }
  }

  // ---------- barriers: low walls with glowing warm strips on both edges ----------
  function collectBarriers(items, cam) {
    var S = T.SAMPLES, n = S.length;
    for (var i = 0; i < n; i += 2) {
      var a = S[i], b = S[(i + 2) % n];
      // skip far segments (behind camera or beyond 260 units)
      var mid = [(a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2];
      var d = M.eyeDepth(cam, mid);
      if (d > 260) continue;
      var toMid = M.vsub(mid, cam.eye);
      var fwd = M.vsub([b.x, b.y, b.z], [a.x, a.y, a.z]);
      // keep segments roughly in front of the camera
      var camFwd = M.vsub([a.x + a.tx * 10, a.y, a.z + a.tz * 10], [a.x, a.y, a.z]);
      for (var side = -1; side <= 1; side += 2) {
        var lat = side * (T.ROAD_HALF + 1.1);
        var ax = a.x + a.nx * lat, az = a.z + a.nz * lat;
        var bx = b.x + b.nx * lat, bz = b.z + b.nz * lat;
        var ay = a.y, by = b.y;
        // wall face (dark) + glowing top strip (warm)
        pushItem(items, cam, [
          [ax, ay, az], [bx, by, bz], [bx, by + 1.05, bz], [ax, ay + 1.05, az]
        ], '#232838', 1);
        pushItem(items, cam, [
          [ax, ay + 0.82, az], [bx, by + 0.82, bz], [bx, by + 1.05, bz], [ax, ay + 1.05, az]
        ], '#ffb84d', 0.95, true);
      }
    }
  }

  R.pushItem = pushItem;
  R.collectBuildings = collectBuildings;
  R.collectLights = collectLights;
  R.collectBarriers = collectBarriers;
})(window);

// render.js (part 3) — the wet track: dark asphalt ribbon, white edge lines,
// centre dashes, red/white curbs on corners, and the wet-look: warm reflection
// streaks under every floodlight, barrier glow smeared on the asphalt, and a
// specular band running down the racing line.
(function (global) {
  'use strict';
  var M = global.M3;
  var R = global.RENDER;
  var T = global.TRACK;
  var CU = global.ColorUtil;

  function collectTrack(items, cam, streaks) {
    var S = T.SAMPLES, n = S.length;
    var eye = cam.eye;
    for (var i = 0; i < n; i++) {
      var a = S[i], b = S[(i + 1) % n];
      var mid = [(a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2];
      var d = M.eyeDepth(cam, mid);
      if (d > 300) continue;
      // keep only segments in front of the camera
      var toMid = M.vsub(mid, eye);
      var look = M.vsub([eye[0] + 0, eye[1], eye[2]], eye); // placeholder, replaced below
      // forward test via camera view direction (approx: vector from eye to target)
      var fwd = cam._fwd;
      if (fwd && M.vdot(toMid, fwd) < -12) continue;

      var ah = T.ROAD_HALF;
      // asphalt quad (slightly varied shade per segment for texture)
      var shade = (i % 2 === 0) ? '#252a36' : '#232834';
      R.pushItem(items, cam, [
        [a.x + a.nx * ah, a.y, a.z + a.nz * ah],
        [b.x + b.nx * ah, b.y, b.z + b.nz * ah],
        [b.x - b.nx * ah, b.y, b.z - b.nz * ah],
        [a.x - a.nx * ah, a.y, a.z - a.nz * ah]
      ], shade, 1);
      // edge lines (thin white strips on both edges)
      for (var side = -1; side <= 1; side += 2) {
        var e = side * (ah - 0.35), w = 0.35;
        R.pushItem(items, cam, [
          [a.x + a.nx * (e - w), a.y + 0.03, a.z + a.nz * (e - w)],
          [b.x + b.nx * (e - w), b.y + 0.03, b.z + b.nz * (e - w)],
          [b.x + b.nx * (e + w), b.y + 0.03, b.z + b.nz * (e + w)],
          [a.x + a.nx * (e + w), a.y + 0.03, a.z + a.nz * (e + w)]
        ], '#dfe6ee', 0.85);
      }
      // centre dashes (every 3rd segment)
      if (i % 3 === 0) {
        R.pushItem(items, cam, R.groundStrip(
          [a.x, a.y + 0.03, a.z], [b.x, b.y + 0.03, b.z], 0.28, 0
        ), '#e8eef4', 0.8);
      }
      // curbs on corners: red/white blocks on the outside edge
      var curve = Math.abs(a.curve);
      if (curve > 0.012) {
        var outSide = a.curve > 0 ? -1 : 1; // outside of the turn
        var red = ((i / 2) | 0) % 2 === 0;
        var c0 = outSide * ah, c1 = outSide * (ah + 1.1);
        R.pushItem(items, cam, [
          [a.x + a.nx * c0, a.y + 0.04, a.z + a.nz * c0],
          [b.x + b.nx * c0, b.y + 0.04, b.z + b.nz * c0],
          [b.x + b.nx * c1, b.y + 0.04, b.z + b.nz * c1],
          [a.x + a.nx * c1, a.y + 0.04, a.z + a.nz * c1]
        ], red ? '#c22a2a' : '#e8e8e8', 0.95);
      }
      // wet reflection streaks: warm smears on the asphalt under the lights
      // (screen-space vertical streaks are added in the glow pass; here the
      // in-world elongated pools that sit on the road surface)
      if (i % 9 === 0) {
        var li = T.LIGHTS[Math.floor(i / 9) % T.LIGHTS.length];
        if (li) {
          var lp = T.posAt(li.s, -li.side * 1.5);
          var near = M.eyeDepth(cam, lp) < 220;
          if (near) {
            R.pushItem(items, cam, R.groundStrip(
              T.posAt(li.s - 0.006, -li.side * 1.5),
              T.posAt(li.s + 0.006, -li.side * 1.5),
              2.6, lp[1] + 0.06
            ), 'rgba(255,190,100,0.20)', 0.20);
          }
        }
      }
    }
    // specular band: a glossy streak down the racing line (floodlight shine)
    for (var j = 0; j < n; j += 3) {
      var p = S[j], q = S[(j + 3) % n];
      var m2 = [(p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2];
      if (M.eyeDepth(cam, m2) > 240) continue;
      var lat2 = ((j / 3) % 2 === 0) ? 1.5 : -1.5;
      R.pushItem(items, cam, R.groundStrip(
        [p.x + p.nx * lat2, p.y + 0.05, p.z + p.nz * lat2],
        [q.x + q.nx * lat2, q.y + 0.05, q.z + q.nz * lat2],
        0.9, 0
      ), 'rgba(190,210,255,0.07)', 0.07);
    }
  }

  // Skid marks: dark translucent quads at stored rear-wheel positions.
  function collectSkids(items, cam, skids) {
    for (var i = 0; i < skids.length; i++) {
      var s = skids[i];
      if (M.eyeDepth(cam, s.p) > 200) continue;
      R.pushItem(items, cam, [
        [s.p[0] - s.rx * 0.3, s.p[1] + 0.05, s.p[2] - s.rz * 0.3],
        [s.p[0] + s.rx * 0.3, s.p[1] + 0.05, s.p[2] + s.rz * 0.3],
        [s.q[0] + s.rx * 0.3, s.q[1] + 0.05, s.q[2] + s.rz * 0.3],
        [s.q[0] - s.rx * 0.3, s.q[1] + 0.05, s.q[2] - s.rz * 0.3]
      ], 'rgba(8,8,12,0.55)', 0.55);
    }
  }

  // Checkered start/finish band across the road at s = 0 (2 rows x 8 cols).
  function collectStartLine(items, cam) {
    var rows = 2, cols = 8, ds = 0.0009, half = T.ROAD_HALF;
    for (var r = 0; r < rows; r++) {
      var s0 = -ds + r * ds, s1 = s0 + ds;
      for (var c = 0; c < cols; c++) {
        var l0 = -half + c * (2 * half / cols), l1 = l0 + 2 * half / cols;
        var a = T.posAt(s0, l0), b = T.posAt(s1, l0),
            d = T.posAt(s1, l1), e = T.posAt(s0, l1);
        var y = (a[1] + b[1] + d[1] + e[1]) / 4 + 0.04;
        R.pushItem(items, cam, [
          [a[0], y, a[2]], [b[0], y, b[2]], [d[0], y, d[2]], [e[0], y, e[2]]
        ], (r + c) % 2 === 0 ? '#f2f2f2' : '#111111', 0.95);
      }
    }
  }

  R.collectTrack = collectTrack;
  R.collectSkids = collectSkids;
  R.collectStartLine = collectStartLine;
})(window);

// render.js (part 4) — cars: emit the F1 models, mirror them on the wet
// asphalt (true planar reflection), kick up spray, and stamp the race numbers
// on the rear wings like the reference (blue 23, yellow 4, red 16).
(function (global) {
  'use strict';
  var M = global.M3;
  var R = global.RENDER;
  var CU = global.ColorUtil;

  // Emit one car into items, plus its wet-road mirror image.
  // state: {color, dark, pos, heading, number}
  function collectCar(items, cam, car, spray, numbers, speedKmh) {
    var tmp = [];
    var res = global.CAR.emitCar(car.color, car.dark, car.pos, car.heading, tmp);
    var groundY = car.pos[1];
    for (var i = 0; i < tmp.length; i++) {
      var f = tmp[i];
      f.depth = R.quadDepth(cam, f.p);
      f.layer = 2; // cars draw last (over road and over their own reflections)
      items.push(f);
      // --- planar mirror: flip across the road plane, squash toward it ---
      if (!f.glow) {
        var mp = [];
        for (var k = 0; k < 4; k++) {
          var p = f.p[k];
          mp.push([p[0], groundY + (groundY - p[1]) * 0.45, p[2]]);
        }
        items.push({
          p: mp,
          color: CU.shade(f.color, 0.45, 0),
          alpha: 0.20,
          glow: false,
          depth: R.quadDepth(cam, mp),
          layer: 1 // mirrors draw after the road, before the cars
        });
      }
    }
    // --- spray behind the rear wheels at speed ---
    if (speedKmh > 90) {
      var strength = Math.min(1, (speedKmh - 90) / 180);
      for (var w = 0; w < res.wheelWorld.length; w++) {
        var wp = res.wheelWorld[w];
        var back = [Math.sin(car.heading), 0, Math.cos(car.heading)];
        for (var s = 0; s < 2; s++) {
          var off = 1.2 + s * 1.6 + (w % 2) * 0.7;
          var sp = [
            wp[0] - back[0] * off + (w < 2 ? -0.4 : 0.4),
            wp[1] + 0.3 + s * 0.5,
            wp[2] - back[2] * off
          ];
          var pr = M.project(cam, sp);
          if (pr) spray.push({ x: pr.x, y: pr.y, r: 9 + s * 12 + strength * 10, a: 0.10 + strength * 0.10 });
        }
      }
    }
    // --- race number on the rear wing endplate (screen-space text) ---
    if (car.number) {
      var rear = [
        car.pos[0] - Math.sin(car.heading) * 2.6,
        car.pos[1] + 1.05,
        car.pos[2] - Math.cos(car.heading) * 2.6
      ];
      var rp = M.project(cam, rear);
      if (rp) {
        var size = Math.max(9, Math.min(26, 650 / Math.max(8, rp.depth)));
        numbers.push({ x: rp.x, y: rp.y, size: size, text: car.number, color: '#ffffff' });
      }
    }
  }

  R.collectCar = collectCar;
})(window);

// render.js (part 5) — screen-space effects and the orchestrator:
// rain streaks, speed lines, floodlight halos, vertical wet-reflection smears,
// spray puffs, race numbers, then the full frame in painter order.
(function (global) {
  'use strict';
  var M = global.M3;
  var R = global.RENDER;
  var T = global.TRACK;

  // ---------- rain: seeded diagonal streaks (static in frozen shots) ----------
  var RAIN = [];
  (function () {
    var r = T.rng(4242);
    for (var i = 0; i < 90; i++) {
      RAIN.push({ x: r(), y: r(), len: 9 + r() * 14, a: 0.05 + r() * 0.09, v: 0.35 + r() * 0.5 });
    }
  })();

  function drawRain(ctx, t) {
    ctx.strokeStyle = '#cfe0ff';
    ctx.lineWidth = 1;
    for (var i = 0; i < RAIN.length; i++) {
      var d = RAIN[i];
      var y = ((d.y + t * d.v * 0.12) % 1) * R.H;
      var x = (d.x * R.W + y * 0.12) % R.W;
      ctx.globalAlpha = d.a;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - d.len * 0.18, y + d.len);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // ---------- speed lines at the frame edges when very fast ----------
  function drawSpeedLines(ctx, speedKmh) {
    if (speedKmh < 215) return;
    var a = Math.min(0.5, (speedKmh - 215) / 120);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    var r = T.rng(99);
    for (var i = 0; i < 14; i++) {
      var ang = r() * Math.PI * 2;
      var r0 = 0.42 + r() * 0.08, r1 = r0 + 0.06 + r() * 0.05;
      var cx = R.W / 2, cy = R.H / 2;
      ctx.globalAlpha = a * (0.25 + r() * 0.3);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * R.W * r0, cy + Math.sin(ang) * R.H * r0);
      ctx.lineTo(cx + Math.cos(ang) * R.W * r1, cy + Math.sin(ang) * R.H * r1);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // ---------- glow pass: halos + vertical wet smears under every light ----------
  function drawGlowPass(ctx, cam, glows) {
    // halos at floodlight heads
    for (var i = 0; i < glows.length; i++) {
      var g = glows[i];
      var rad = g.r * (1 - Math.min(0.7, g.depth / 400));
      var grad = ctx.createRadialGradient(g.x, g.y, 0, g.x, g.y, rad);
      grad.addColorStop(0, 'rgba(' + g.color + ',' + g.a + ')');
      grad.addColorStop(1, 'rgba(' + g.color + ',0)');
      ctx.fillStyle = grad;
      ctx.fillRect(g.x - rad, g.y - rad, rad * 2, rad * 2);
    }
    // vertical reflection smears: each floodlight smears down the wet asphalt
    var L = T.LIGHTS;
    for (var j = 0; j < L.length; j++) {
      var li = L[j];
      var head = [li.x, li.y + li.height, li.z];
      var base = T.posAt(li.s, -li.side * 1.5);
      var hp = M.project(cam, head), bp = M.project(cam, base);
      if (!hp || !bp) continue;
      var len = Math.max(26, Math.min(150, 9000 / Math.max(30, bp.depth)));
      var wdt = Math.max(5, Math.min(26, 700 / Math.max(30, bp.depth)));
      var grad2 = ctx.createLinearGradient(0, bp.y, 0, bp.y + len);
      grad2.addColorStop(0, 'rgba(255,196,110,0.45)');
      grad2.addColorStop(1, 'rgba(255,196,110,0)');
      ctx.fillStyle = grad2;
      ctx.fillRect(bp.x - wdt / 2, bp.y, wdt, len);
    }
  }

  // ---------- spray puffs + race numbers (screen space) ----------
  function drawSpray(ctx, spray) {
    for (var i = 0; i < spray.length; i++) {
      var s = spray[i];
      var grad = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.r);
      grad.addColorStop(0, 'rgba(220,228,240,' + s.a + ')');
      grad.addColorStop(1, 'rgba(220,228,240,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  function drawNumbers(ctx, numbers) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (var i = 0; i < numbers.length; i++) {
      var n = numbers[i];
      ctx.font = 'bold ' + Math.round(n.size) + 'px Arial, sans-serif';
      ctx.fillStyle = n.color;
      ctx.fillText(n.text, n.x, n.y);
    }
  }

  // ---------- the frame ----------
  // state: {player, rivals, skids, speedKmh, time}
  // player/rival: {color, dark, pos, heading, number, speedKmh}
  function renderScene(ctx, cam, state) {
    R.drawSky(ctx, cam);
    var items = [], glows = [], spray = [], numbers = [];
    R.collectBuildings(items, cam);
    R.collectLights(items, cam, glows);
    R.collectBarriers(items, cam);
    R.collectTrack(items, cam);
    R.collectStartLine(items, cam);
    R.collectSkids(items, cam, state.skids || []);
    // rivals first (they sit ahead, drawn under the player in layer order)
    for (var i = 0; i < state.rivals.length; i++) {
      var rv = state.rivals[i];
      R.collectCar(items, cam, rv, spray, numbers, rv.speedKmh || 200);
    }
    R.collectCar(items, cam, state.player, spray, numbers, state.speedKmh);
    // painter sort: layer first (road 0, mirrors 1, cars 2), then far-to-near
    items.sort(function (a, b) {
      if (a.layer !== b.layer) return a.layer - b.layer;
      return b.depth - a.depth;
    });
    for (var j = 0; j < items.length; j++) {
      var it = items[j];
      var sp = R.projectQuad(cam, it.p);
      if (!sp) continue;
      if (it.glow) ctx.globalCompositeOperation = 'lighter';
      R.fillQuad(ctx, sp, it.color, it.alpha);
      if (it.glow) ctx.globalCompositeOperation = 'source-over';
    }
    drawGlowPass(ctx, cam, glows);
    drawSpray(ctx, spray);
    drawNumbers(ctx, numbers);
    drawRain(ctx, state.time || 0);
    drawSpeedLines(ctx, state.speedKmh || 0);
  }

  R.renderScene = renderScene;
  R.drawRain = drawRain;
  R.drawSpeedLines = drawSpeedLines;
})(window);
