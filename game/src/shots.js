// shots.js — deterministic frozen frames for the 4 screenshots.
// 01-play mirrors the reference: LAP 2/3, 01:23.456, P2, SECTOR 2, 287 km/h,
// gear 7, blue #23 ahead-left and yellow #4 ahead-right on a floodlit straight.
// All original, hand-written.
(function (global) {
  'use strict';
  var T = global.TRACK;

  var SHOTS = {
    play: {
      s: 0.08, lap: 2, time: 83.456, speed: 287, lat: 0.8,
      pos: 2, sector: 2,
      rivals: [
        { s: 0.006, lat: 2.2 },    // blue #23 — ahead, same lap
        { s: 0.010, lat: -2.0 },   // yellow #4 — ahead on the road, a lap down
        { s: -0.009, lat: 1.0 }    // green #7 — behind
      ],
      lapDown: [1] // rival index 1 (yellow) is a lap down: P2 stays honest
    },
    start: {
      s: 0.0, lap: 1, time: 0, speed: 0, lat: 0,
      pos: 3, sector: 1, countdown: 3,
      rivals: [
        { s: 0.007, lat: 2.4 },
        { s: 0.007, lat: -2.4 },
        { s: -0.02, lat: 2.5 }   // well behind the camera, out of frame
      ],
      lapDown: []
    },
    hairpin: {
      s: 0.80, lap: 2, time: 61.2, speed: 118, lat: -1.2,
      pos: 2, sector: 3,
      rivals: [
        { s: 0.008, lat: 1.6 },
        { s: 0.004, lat: -1.8 },
        { s: 0.012, lat: -1.2 }   // ahead in the corner, clear of the camera
      ],
      lapDown: []
    },
    finish: {
      s: 0.0, lap: 3, time: 151.4, speed: 288, lat: 0.4,
      pos: 1, sector: 3,
      rivals: [
        { s: -0.010, lat: 2.0 },
        { s: -0.018, lat: -2.0 },
        { s: -0.026, lat: 0.8 }
      ],
      lapDown: []
    }
  };

  function applyShot(name) {
    var def = SHOTS[name] || SHOTS.play;
    var st = global.GAME.state;
    global.GAME.reset(true);
    st.shotMode = true;
    st.mode = 'racing';
    st.s = def.s; st.lap = def.lap; st.time = def.time;
    st.speed = def.speed; st.lat = def.lat;
    st.pos = def.pos; st.sector = def.sector;
    st.fuel = 78; st.ers = 54; st.drs = (name === 'play' || name === 'finish');
    st.shotCountdown = def.countdown || 0;
    var g = 1;
    var GEARS = [0, 55, 95, 135, 175, 215, 255, 290, 312];
    for (var i = 1; i < GEARS.length; i++) if (st.speed >= GEARS[i]) g = i + 1;
    st.gear = Math.min(8, g);
    st.total = st.lap + st.s;
    var p = T.sampleAt(st.s);
    st.heading = Math.atan2(p.tx, p.tz);
    st.pos3 = T.posAt(st.s, st.lat);
    // rivals
    global.RIVALS.placeForShot(st.rivals, def.s, def.lap, def.rivals);
    for (var k = 0; k < (def.lapDown || []).length; k++) {
      var rv = st.rivals[def.lapDown[k]];
      rv.lap = def.lap - 1;
      rv.total = rv.lap + rv.s;
    }
    // countdown overlay for the start shot
    var cd = document.getElementById('countdown');
    if (cd) {
      if (def.countdown) {
        cd.textContent = String(def.countdown);
        cd.style.display = 'block';
      } else cd.style.display = 'none';
    }
    // pre-place a few skid marks for the play / hairpin shots (a longer
    // braking-zone trail for the hairpin)
    st.skids = [];
    if (name === 'hairpin' || name === 'play') {
      var nSkids = name === 'hairpin' ? 9 : 5;
      for (var m = 1; m <= nSkids; m++) {
        var bs = def.s - m * 0.0016;
        var bp = T.posAt(bs, def.lat + (m % 2 === 0 ? 0.9 : -0.9));
        var bp2 = T.posAt(bs - 0.0012, def.lat + (m % 2 === 0 ? 0.9 : -0.9));
        var hd = Math.atan2(T.sampleAt(bs).tx, T.sampleAt(bs).tz);
        st.skids.push({ p: bp, q: bp2, rx: Math.sin(hd), rz: Math.cos(hd) });
      }
    }
    document.body.classList.add('shot');
  }

  global.SHOTS = { SHOTS: SHOTS, applyShot: applyShot };
})(window);

// shots.js (part 2) — boot: a ?shot= URL renders one frozen frame and stops
// (for screenshots); a plain URL starts the live race with the countdown.
(function (global) {
  'use strict';

  function param(name) {
    var m = new RegExp('[?&]' + name + '=([^&]*)').exec(window.location.search);
    return m ? decodeURIComponent(m[1]) : null;
  }

  function boot() {
    var shot = param('shot');
    if (shot) {
      global.SHOTS.applyShot(shot);
      // render synchronously on load so headless screenshots always capture
      // the finished frame, then once more after fonts settle.
      global.GAME.renderOnce();
      window.addEventListener('load', function () { global.GAME.renderOnce(); });
      setTimeout(function () { global.GAME.renderOnce(); }, 300);
    } else {
      global.GAME.start();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window);
