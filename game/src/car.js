// car.js — open-wheel F1 single-seater model, built from boxes in car-local
// space (x = right, y = up, z = forward, front = +z). All original, hand-written.
// The rear wing, halo and exposed slicks are the silhouette the reference shows.
(function (global) {
  'use strict';

  // ---------- tiny color helpers (shared with render.js) ----------
  function hexToRgb(hex) {
    var h = hex.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)];
  }
  function rgbToHex(r, g, b) {
    function p(v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? '0' : '') + v.toString(16); }
    return '#' + p(r) + p(g) + p(b);
  }
  // shade a hex color by factor; warm > 0 mixes toward floodlight amber.
  function shade(hex, factor, warm) {
    var c = hexToRgb(hex);
    var w = warm || 0;
    var r = c[0] * factor + 255 * w * 0.25;
    var g = c[1] * factor + 200 * w * 0.25;
    var b = c[2] * factor + 120 * w * 0.25;
    return rgbToHex(r, g, b);
  }
  global.ColorUtil = { hexToRgb: hexToRgb, rgbToHex: rgbToHex, shade: shade };

  // ---------- F1 body: boxes {cx,cy,cz, sx,sy,sz, color, glow} ----------
  // Local origin: ground centre of the car. Length ~5.6, width ~2.0.
  function f1Boxes(color, dark) {
    var C = color, D = dark;
    return [
      // floor + diffuser (low, dark)
      { cx: 0, cy: 0.22, cz: -0.4, sx: 1.7, sy: 0.22, sz: 4.6, color: D },
      // main chassis / monocoque (narrow centre spine)
      { cx: 0, cy: 0.55, cz: 0.1, sx: 0.85, sy: 0.55, sz: 3.4, color: C },
      // nose cone (tapered look via two stacked boxes)
      { cx: 0, cy: 0.45, cz: 2.15, sx: 0.55, sy: 0.35, sz: 1.3, color: C },
      { cx: 0, cy: 0.32, cz: 2.55, sx: 0.35, sy: 0.22, sz: 0.6, color: C },
      // front wing (wide, low, slightly forward)
      { cx: 0, cy: 0.18, cz: 2.78, sx: 2.0, sy: 0.10, sz: 0.45, color: D },
      { cx: 0, cy: 0.28, cz: 2.72, sx: 1.9, sy: 0.07, sz: 0.22, color: C },
      // front wing endplates
      { cx: -1.0, cy: 0.32, cz: 2.75, sx: 0.06, sy: 0.28, sz: 0.5, color: C },
      { cx: 1.0, cy: 0.32, cz: 2.75, sx: 0.06, sy: 0.28, sz: 0.5, color: C },
      // sidepods (flanking the cockpit)
      { cx: -0.72, cy: 0.5, cz: -0.2, sx: 0.5, sy: 0.45, sz: 2.0, color: C },
      { cx: 0.72, cy: 0.5, cz: -0.2, sx: 0.5, sy: 0.45, sz: 2.0, color: C },
      // sidepod inlets (dark)
      { cx: -0.72, cy: 0.52, cz: 0.75, sx: 0.52, sy: 0.3, sz: 0.25, color: D },
      { cx: 0.72, cy: 0.52, cz: 0.75, sx: 0.52, sy: 0.3, sz: 0.25, color: D },
      // engine cover + shark fin
      { cx: 0, cy: 0.85, cz: -0.9, sx: 0.5, sy: 0.35, sz: 1.6, color: C },
      { cx: 0, cy: 1.05, cz: -1.1, sx: 0.06, sy: 0.35, sz: 1.4, color: C },
      // cockpit opening (dark) + driver helmet
      { cx: 0, cy: 0.82, cz: 0.35, sx: 0.6, sy: 0.18, sz: 0.9, color: '#0a0a12' },
      { cx: 0, cy: 0.98, cz: 0.45, sx: 0.34, sy: 0.3, sz: 0.34, color: '#111118' },
      // halo: arc over the cockpit (7 small boxes)
      { cx: -0.42, cy: 1.02, cz: 0.55, sx: 0.14, sy: 0.12, sz: 0.3, color: D },
      { cx: -0.3, cy: 1.12, cz: 0.72, sx: 0.14, sy: 0.12, sz: 0.3, color: D },
      { cx: 0, cy: 1.16, cz: 0.78, sx: 0.5, sy: 0.12, sz: 0.28, color: D },
      { cx: 0.3, cy: 1.12, cz: 0.72, sx: 0.14, sy: 0.12, sz: 0.3, color: D },
      { cx: 0.42, cy: 1.02, cz: 0.55, sx: 0.14, sy: 0.12, sz: 0.3, color: D },
      // mirrors
      { cx: -0.55, cy: 0.95, cz: 0.75, sx: 0.16, sy: 0.08, sz: 0.12, color: D },
      { cx: 0.55, cy: 0.95, cz: 0.75, sx: 0.16, sy: 0.08, sz: 0.12, color: D },
      // REAR WING: the signature — wide, tall, two elements + endplates
      { cx: 0, cy: 1.05, cz: -2.55, sx: 1.9, sy: 0.55, sz: 0.12, color: C },
      { cx: 0, cy: 0.72, cz: -2.5, sx: 1.7, sy: 0.12, sz: 0.3, color: C },
      { cx: -0.98, cy: 0.9, cz: -2.55, sx: 0.08, sy: 0.85, sz: 0.5, color: D },
      { cx: 0.98, cy: 0.9, cz: -2.55, sx: 0.08, sy: 0.85, sz: 0.5, color: D },
      // rear wing top flap (darker red, DRS slot look)
      { cx: 0, cy: 1.32, cz: -2.55, sx: 1.9, sy: 0.08, sz: 0.12, color: '#7a0808' },
      // DRS slot gap: thin dark line between the wing elements
      { cx: 0, cy: 0.88, cz: -2.56, sx: 1.9, sy: 0.06, sz: 0.14, color: '#0a0a0a' },
      // diffuser + rain light (red glow at the rear centre)
      { cx: 0, cy: 0.18, cz: -2.72, sx: 1.1, sy: 0.22, sz: 0.12, color: D },
      { cx: 0, cy: 0.45, cz: -2.78, sx: 0.16, sy: 0.16, sz: 0.06, color: '#ff2a1a', glow: true }
    ];
  }

  // Wheels: 4 exposed slicks. Fronts smaller than rears (F1 rears are wider).
  function f1Wheels() {
    var W = '#17171d', HUB = '#3a3f4a';
    return [
      { cx: -0.92, cy: 0.36, cz: 1.85, sx: 0.38, sy: 0.72, sz: 0.72, color: W, hub: HUB, side: -1 },
      { cx: 0.92, cy: 0.36, cz: 1.85, sx: 0.38, sy: 0.72, sz: 0.72, color: W, hub: HUB, side: 1 },
      { cx: -0.95, cy: 0.38, cz: -1.85, sx: 0.44, sy: 0.76, sz: 0.76, color: W, hub: HUB, side: -1 },
      { cx: 0.95, cy: 0.38, cz: -1.85, sx: 0.44, sy: 0.76, sz: 0.76, color: W, hub: HUB, side: 1 }
    ];
  }

  global.CAR = { f1Boxes: f1Boxes, f1Wheels: f1Wheels };
})(window);

// car.js (part 2) — box-to-faces emission with night shading, and the
// world-space transform (rotate by heading, translate to track position).
(function (global) {
  'use strict';
  var M = global.M3;
  var CU = global.ColorUtil;

  // Face shading at night: top faces catch warm floodlight, sides stay dark,
  // the rear face is darkest (we mostly see the rear of rivals ahead).
  // normal: [nx,ny,nz] unit-ish axis. Returns a shaded hex color.
  function shadeFace(hex, n, glow) {
    if (glow) return hex; // rain light / glowing parts stay full-bright
    var f;
    if (n[1] > 0.5) f = 1.18;          // top: floodlit
    else if (n[1] < -0.5) f = 0.35;    // bottom: near black
    else if (n[2] > 0.5) f = 0.92;     // front: some light
    else if (n[2] < -0.5) f = 0.62;    // rear: dark
    else f = 0.78;                      // sides
    var warm = n[1] > 0.5 ? 0.55 : 0.15;
    return CU.shade(hex, f, warm);
  }

  // Emit the 6 faces of an axis-aligned box (local space) as world quads.
  // box: {cx,cy,cz,sx,sy,sz,color,glow}. rotY: heading. pos: [x,y,z] world.
  // Returns array of {p:[[x,y,z]x4], color, glow, depth} (depth filled later).
  function emitBox(box, rotY, pos, out) {
    var hx = box.sx / 2, hy = box.sy / 2, hz = box.sz / 2;
    var cx = box.cx, cy = box.cy, cz = box.cz;
    // 8 corners, local
    var c = [
      [cx - hx, cy - hy, cz - hz], [cx + hx, cy - hy, cz - hz],
      [cx + hx, cy + hy, cz - hz], [cx - hx, cy + hy, cz - hz],
      [cx - hx, cy - hy, cz + hz], [cx + hx, cy - hy, cz + hz],
      [cx + hx, cy + hy, cz + hz], [cx - hx, cy + hy, cz + hz]
    ];
    // faces: [corner indices, normal]
    var faces = [
      { idx: [4, 5, 6, 7], n: [0, 0, 1] },   // front
      { idx: [1, 0, 3, 2], n: [0, 0, -1] },  // rear
      { idx: [3, 7, 6, 2], n: [0, 1, 0] },   // top
      { idx: [0, 1, 5, 4], n: [0, -1, 0] },  // bottom
      { idx: [1, 2, 6, 5], n: [1, 0, 0] },   // right
      { idx: [0, 4, 7, 3], n: [-1, 0, 0] }   // left
    ];
    var cos = Math.cos(rotY), sin = Math.sin(rotY);
    function xform(p) {
      // rotate about Y: x' = x*cos + z*sin ; z' = -x*sin + z*cos (matches matRotY)
      var x = p[0] * cos + p[2] * sin;
      var z = -p[0] * sin + p[2] * cos;
      return [x + pos[0], p[1] + pos[1], z + pos[2]];
    }
    for (var i = 0; i < faces.length; i++) {
      var f = faces[i];
      // skip the bottom face entirely (never visible, saves overdraw)
      if (f.n[1] < -0.5) continue;
      var pts = [];
      for (var k = 0; k < 4; k++) pts.push(xform(c[f.idx[k]]));
      out.push({
        p: pts,
        color: shadeFace(box.color, f.n, box.glow),
        glow: !!box.glow,
        depth: 0
      });
    }
  }

  // Emit a whole F1 car (body + wheels) as world quads.
  // pos: [x,y,z] world of the car centre (ground). heading: radians.
  // Returns {faces, wheelWorld} — wheelWorld holds the 4 wheel centres (world)
  // for spray / skid placement.
  function emitCar(color, dark, pos, heading, out) {
    var boxes = global.CAR.f1Boxes(color, dark);
    for (var i = 0; i < boxes.length; i++) emitBox(boxes[i], heading, pos, out);
    var wheels = global.CAR.f1Wheels();
    var wheelWorld = [];
    var cos = Math.cos(heading), sin = Math.sin(heading);
    for (var j = 0; j < wheels.length; j++) {
      var w = wheels[j];
      emitBox(w, heading, pos, out);
      // wheel centre in world space (for spray puffs)
      var x = w.cx * cos + w.cz * sin, z = -w.cx * sin + w.cz * cos;
      wheelWorld.push([x + pos[0], pos[1] + w.cy, z + pos[2]]);
      // hub cap: small bright quad on the outer side face of the wheel
      var hub = {
        cx: w.cx + w.side * (w.sx / 2 + 0.01), cy: w.cy, cz: w.cz,
        sx: 0.02, sy: 0.42, sz: 0.42, color: w.hub
      };
      emitBox(hub, heading, pos, out);
    }
    return { faces: out, wheelWorld: wheelWorld };
  }

  global.CAR.emitBox = emitBox;
  global.CAR.emitCar = emitCar;
  global.CAR.shadeFace = shadeFace;
})(window);
