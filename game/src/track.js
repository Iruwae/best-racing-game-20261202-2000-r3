// track.js — Lumen Night GP street circuit: closed-loop spline with elevation,
// floodlights, barriers and a lit city skyline. All original, hand-written.
(function (global) {
  'use strict';

  // Deterministic RNG (mulberry32) so re-shoots are byte-identical.
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------- circuit centreline (closed loop, x = east, z = south) ----------
  // Shape mirrors the reference minimap: long start straight along the
  // bottom, a fast right sweeper, a top straight, an S-bend, a tight hairpin.
  var CONTROL = [
    [0, 0], [90, -6], [170, 8], [225, 55], [245, 120], [210, 180],
    [150, 205], [90, 185], [55, 215], [10, 190], [-45, 210],
    [-85, 150], [-70, 80], [-35, 25]
  ];
  var N = 360;                 // samples around the loop
  var ROAD_HALF = 7;           // road half-width (metres-ish units)
  var START_S = 0;             // start/finish line at s = 0

  // Catmull-Rom interpolation through closed control points.
  function catmull(p0, p1, p2, p3, t) {
    var t2 = t * t, t3 = t2 * t;
    return 0.5 * ((2 * p1) + (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
  }

  // Gentle elevation: a hill on the back straight, a dip through the S-bend.
  function elevation(s) {
    return 4.0 * Math.sin(s * Math.PI * 2) + 2.0 * Math.sin(s * Math.PI * 4 + 1.3);
  }

  // Sample the loop. Each sample: {x, z, y, tx, tz (tangent), nx, nz (normal),
  // s (0..1 progress), curve (signed curvature, + = turning left)}.
  var SAMPLES = [];
  (function build() {
    var pts = [];
    var m = CONTROL.length;
    for (var i = 0; i < N; i++) {
      var u = (i / N) * m;
      var k = Math.floor(u) % m;
      var t = u - Math.floor(u);
      var p0 = CONTROL[(k - 1 + m) % m], p1 = CONTROL[k],
          p2 = CONTROL[(k + 1) % m], p3 = CONTROL[(k + 2) % m];
      var x = catmull(p0[0], p1[0], p2[0], p3[0], t);
      var z = catmull(p0[1], p1[1], p2[1], p3[1], t);
      pts.push([x, z]);
    }
    for (var j = 0; j < N; j++) {
      var a = pts[j], b = pts[(j + 1) % N], c = pts[(j + 2) % N];
      var s = j / N;
      // tangent from the next segment
      var dx = b[0] - a[0], dz = b[1] - a[1];
      var dl = Math.sqrt(dx * dx + dz * dz) || 1;
      var tx = dx / dl, tz = dz / dl;
      // normal (left of travel): rotate tangent by +90 deg in XZ plane
      var nx = -tz, nz = tx;
      // curvature from heading change to the following segment
      var ex = c[0] - b[0], ez = c[1] - b[1];
      var el = Math.sqrt(ex * ex + ez * ez) || 1;
      var cross = tx * (ez / el) - tz * (ex / el);
      SAMPLES.push({
        x: a[0], z: a[1], y: elevation(s),
        tx: tx, tz: tz, nx: nx, nz: nz,
        s: s, curve: cross
      });
    }
  })();

  // Interpolated sample at progress s (0..1, wraps).
  function sampleAt(s) {
    s = ((s % 1) + 1) % 1;
    var f = s * N;
    var i = Math.floor(f) % N;
    var t = f - Math.floor(f);
    var a = SAMPLES[i], b = SAMPLES[(i + 1) % N];
    return {
      x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t,
      y: a.y + (b.y - a.y) * t,
      tx: a.tx + (b.tx - a.tx) * t, tz: a.tz + (b.tz - a.tz) * t,
      nx: a.nx + (b.nx - a.nx) * t, nz: a.nz + (b.nz - a.nz) * t,
      s: s, curve: a.curve + (b.curve - a.curve) * t
    };
  }

  // World position at progress s and lateral offset (metres, + = left of travel).
  function posAt(s, lateral) {
    var p = sampleAt(s);
    return [p.x + p.nx * lateral, p.y, p.z + p.nz * lateral];
  }

  // Heading angle (radians, matRotY convention) at progress s.
  function headingAt(s) {
    var p = sampleAt(s);
    return Math.atan2(p.tx, p.tz);
  }

  global.TRACK = {
    CONTROL: CONTROL, SAMPLES: SAMPLES, N: N,
    ROAD_HALF: ROAD_HALF, START_S: START_S,
    sampleAt: sampleAt, posAt: posAt, headingAt: headingAt,
    elevation: elevation, rng: rng
  };
})(window);

// track.js (part 2) — floodlights, glowing barriers and the lit city skyline.
// Buildings sit outside the circuit; floodlights line both edges of the road.
(function (global) {
  'use strict';
  var T = global.TRACK;
  var R = T.rng(1337);

  // ---------- floodlights: tall poles with a bright head, alternating sides ----------
  var LIGHTS = [];
  (function buildLights() {
    for (var i = 0; i < T.N; i += 18) {
      var s = i / T.N;
      var p = T.sampleAt(s);
      var side = (i / 18) % 2 === 0 ? 1 : -1;   // alternate left / right
      var lat = side * (T.ROAD_HALF + 3.5);
      LIGHTS.push({
        x: p.x + p.nx * lat, y: p.y, z: p.z + p.nz * lat,
        s: s, side: side, height: 12 + R() * 3
      });
    }
  })();

  // ---------- glowing barriers: warm light panels on both road edges ----------
  // Each barrier run is a stretch of panels; the renderer draws them as quads
  // with a bright warm strip on top (the orange glow in the reference).
  var BARRIERS = [];
  (function buildBarriers() {
    for (var i = 0; i < T.N; i += 6) {
      var s = i / T.N;
      BARRIERS.push({ s: s, len: 6 / T.N });
    }
  })();

  // ---------- city skyline: dark towers with lit windows, outside the circuit ----------
  var BUILDINGS = [];
  (function buildCity() {
    var spots = [
      [-140, -70, 42, 26], [-110, 120, 30, 34], [-130, 260, 38, 22],
      [60, -80, 34, 40], [150, -70, 28, 26], [280, -40, 44, 30],
      [320, 90, 36, 38], [300, 230, 30, 24], [180, 280, 40, 32],
      [40, 300, 32, 28], [-60, 290, 26, 36], [-160, 200, 34, 30],
      [250, 160, 26, 22], [120, 250, 22, 26], [-100, -20, 24, 30],
      [200, 40, 30, 44], [-160, 40, 28, 26], [90, 130, 20, 20]
    ];
    for (var i = 0; i < spots.length; i++) {
      var b = spots[i];
      var w = b[2], d = b[3];
      var h = 16 + R() * 30;
      // lit windows: grid of small lit cells on the tower faces
      var wins = [];
      var cols = Math.max(2, Math.floor(w / 5)), rows = Math.max(3, Math.floor(h / 4));
      for (var cx = 0; cx < cols; cx++) {
        for (var cy = 0; cy < rows; cy++) {
          if (R() < 0.42) {
            wins.push({
              u: (cx + 0.5) / cols, v: (cy + 0.5) / rows,
              warm: R() < 0.72
            });
          }
        }
      }
      BUILDINGS.push({ x: b[0], z: b[1], w: w, d: d, h: h, wins: wins });
    }
    // background ring: taller, dimmer towers for a second skyline layer
    var bgSpots = [
      [-260, -140, 50, 30], [380, -120, 48, 34], [420, 180, 52, 30],
      [260, 360, 44, 30], [-40, 380, 46, 32], [-240, 330, 40, 28],
      [120, -170, 44, 30], [330, 330, 40, 26]
    ];
    for (var j = 0; j < bgSpots.length; j++) {
      var gb = bgSpots[j];
      var gw = gb[2], gd = gb[3];
      var gh = 45 + R() * 30;
      var gwins = [];
      var gcols = Math.max(2, Math.floor(gw / 5)), grows = Math.max(3, Math.floor(gh / 4));
      for (var gx = 0; gx < gcols; gx++) {
        for (var gy = 0; gy < grows; gy++) {
          if (R() < 0.25) {
            gwins.push({ u: (gx + 0.5) / gcols, v: (gy + 0.5) / grows, warm: R() < 0.5 });
          }
        }
      }
      BUILDINGS.push({ x: gb[0], z: gb[1], w: gw, d: gd, h: gh, wins: gwins, dim: true });
    }
  })();

  // ---------- sectors (for the SECTOR label): 3 equal sectors ----------
  function sectorAt(s) {
    s = ((s % 1) + 1) % 1;
    return s < 1 / 3 ? 1 : (s < 2 / 3 ? 2 : 3);
  }

  // Distance along the loop between two progress values (0..1, forward).
  function progressDelta(from, to) {
    var d = to - from;
    return ((d % 1) + 1) % 1;
  }

  T.LIGHTS = LIGHTS;
  T.BARRIERS = BARRIERS;
  T.BUILDINGS = BUILDINGS;
  T.sectorAt = sectorAt;
  T.progressDelta = progressDelta;
})(window);
