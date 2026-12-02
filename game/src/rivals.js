// rivals.js — the three AI rivals: blue #23, yellow #4, green #7.
// They follow the racing line with per-rival pace and rubber-banding, so the
// field stays close (the reference shows blue and yellow just ahead of red).
(function (global) {
  'use strict';

  // Rival pace is a target speed factor relative to the player's top speed.
  // rubber-band: rivals ease off when far ahead, push when behind.
  var DEFS = [
    { name: 'AZURE', color: '#1e5aff', dark: '#0a1a44', number: '23', pace: 0.985, lat: 2.2, phase: 0.0 },
    { name: 'AURUM', color: '#ffcf00', dark: '#4a3800', number: '4', pace: 0.965, lat: -2.4, phase: 0.35 },
    { name: 'VERDE', color: '#00c853', dark: '#003d1c', number: '7', pace: 0.94, lat: 1.2, phase: 0.7 }
  ];

  function makeRivals() {
    return DEFS.map(function (d, i) {
      return {
        def: d, index: i,
        s: 0, lap: 1, speed: 0,           // speed in km/h
        lat: d.lat, heading: 0,
        pos: [0, 0, 0],                   // world position
        total: 0                          // lap + s, for position ranking
      };
    });
  }

  // Place rivals on the grid behind/ahead of the player for a frozen shot.
  // offsets: array of {s (progress ahead of player, can be negative), lat}.
  function placeForShot(rivals, playerS, playerLap, offsets) {
    for (var i = 0; i < rivals.length; i++) {
      var r = rivals[i];
      var o = offsets[i] || { s: 0.004 * (i + 1), lat: r.def.lat };
      r.s = playerS + o.s;
      if (r.s >= 1) { r.s -= 1; r.lap = playerLap + 1; }
      else if (r.s < 0) { r.s += 1; r.lap = playerLap - 1; }
      else r.lap = playerLap;
      r.lat = o.lat;
      r.speed = 240 + i * 6;
      r.total = r.lap + r.s;
      var p = global.TRACK.sampleAt(r.s);
      r.heading = Math.atan2(p.tx, p.tz);
      r.pos = global.TRACK.posAt(r.s, r.lat);
    }
  }

  global.RIVALS = { DEFS: DEFS, makeRivals: makeRivals, placeForShot: placeForShot };
})(window);

// rivals.js (part 2) — per-frame rival update: follow the line, brake for
// corners, rubber-band to the player so the field stays close and raceable.
(function (global) {
  'use strict';

  var TOP_SPEED = 312;   // km/h, same as the player's top speed
  var ACCEL = 55;        // km/h per second
  var BRAKE = 150;       // km/h per second

  // Corner speed limit from curvature: tighter curve -> slower.
  function cornerLimit(curve) {
    var c = Math.abs(curve);
    if (c < 0.004) return TOP_SPEED;
    if (c < 0.012) return 235;
    if (c < 0.025) return 175;
    return 118;
  }

  function update(rivals, dt, playerTotal) {
    for (var i = 0; i < rivals.length; i++) {
      var r = rivals[i];
      var ahead = r.total - playerTotal;   // >0 means ahead of the player
      // rubber-band: target pace shifts with the gap (clamped)
      var band = 1 + Math.max(-0.06, Math.min(0.06, -ahead * 0.9));
      var target = TOP_SPEED * r.def.pace * band;
      // brake for the corner ahead (look 0.006 progress forward)
      var look = global.TRACK.sampleAt(r.s + 0.006);
      var limit = cornerLimit(look.curve);
      if (limit < target) target = limit;
      // off-line rivals scrub a little speed (they run wider)
      if (Math.abs(r.lat) > 4) target *= 0.97;
      if (r.speed < target) r.speed = Math.min(target, r.speed + ACCEL * dt);
      else r.speed = Math.max(target, r.speed - BRAKE * dt);
      // advance along the loop (speed km/h -> progress per second)
      var loopLen = 1180; // metres, approx. loop length
      var ds = (r.speed / 3.6) * dt / loopLen;
      r.s += ds;
      if (r.s >= 1) { r.s -= 1; r.lap += 1; }
      // gentle lateral weave (racing line breathing)
      var p = global.TRACK.sampleAt(r.s);
      var weave = Math.sin(r.s * Math.PI * 2 * 3 + r.def.phase * 6.28) * 1.1;
      r.lat += ((r.def.lat + weave) - r.lat) * Math.min(1, dt * 1.5);
      r.heading = Math.atan2(p.tx, p.tz);
      r.pos = global.TRACK.posAt(r.s, r.lat);
      r.total = r.lap + r.s;
    }
  }

  // Rank all cars (player + rivals) by total progress -> 1..4.
  function positions(playerTotal, rivals) {
    var all = [{ who: 'player', total: playerTotal }];
    for (var i = 0; i < rivals.length; i++) all.push({ who: i, total: rivals[i].total });
    all.sort(function (a, b) { return b.total - a.total; });
    var rank = { player: 0 };
    for (var j = 0; j < all.length; j++) {
      if (all[j].who === 'player') rank.player = j + 1;
      else rank['r' + all[j].who] = j + 1;
    }
    return rank;
  }

  global.RIVALS.update = update;
  global.RIVALS.positions = positions;
  global.RIVALS.TOP_SPEED = TOP_SPEED;
})(window);
