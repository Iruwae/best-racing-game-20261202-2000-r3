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
  // mix two hex colors: t=0 -> a, t=1 -> b.
  function mix(hexA, hexB, t) {
    var a = hexToRgb(hexA), b = hexToRgb(hexB);
    return rgbToHex(
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t);
  }
  global.ColorUtil = { hexToRgb: hexToRgb, rgbToHex: rgbToHex, shade: shade, mix: mix };

  // ---------- F1 body: boxes + tapered prisms {cx,cy,cz, sx,sy,sz, color, glow} ----------
  // Tapered prisms carry taper:true with sxR (rear width) and sxF (front width).
  // Local origin: ground centre of the car. Length ~5.6, width ~2.0.
  function f1Boxes(color, dark) {
    var C = color, D = dark;
    return [
      // floor + diffuser (low, dark) + diffuser strakes (vertical fins).
      // Strakes are pale metal and protrude past the floor's rear edge so
      // they read from behind instead of vanishing into the dark floor.
      { cx: 0, cy: 0.22, cz: -0.4, sx: 1.7, sy: 0.22, sz: 4.6, color: D },
      { cx: 0, cy: 0.16, cz: -2.55, sx: 1.5, sy: 0.18, sz: 0.4, color: D },
      { cx: -0.45, cy: 0.18, cz: -2.68, sx: 0.05, sy: 0.3, sz: 0.35, color: '#565d6b' },
      { cx: -0.15, cy: 0.18, cz: -2.68, sx: 0.05, sy: 0.3, sz: 0.35, color: '#565d6b' },
      { cx: 0.15, cy: 0.18, cz: -2.68, sx: 0.05, sy: 0.3, sz: 0.35, color: '#565d6b' },
      { cx: 0.45, cy: 0.18, cz: -2.68, sx: 0.05, sy: 0.3, sz: 0.35, color: '#565d6b' },
      { cx: 0, cy: 0.33, cz: -2.66, sx: 1.3, sy: 0.05, sz: 0.12, color: '#3a3f4a' },
      // main chassis / monocoque: tapered spine, wide at the rear, narrow forward
      { cx: 0, cy: 0.55, cz: 0.1, taper: true, sxR: 0.95, sxF: 0.6, sy: 0.55, sz: 3.4, color: C },
      // nose cone: long taper down to a narrow tip
      { cx: 0, cy: 0.45, cz: 2.15, taper: true, sxR: 0.6, sxF: 0.28, sy: 0.35, sz: 1.3, color: C },
      { cx: 0, cy: 0.32, cz: 2.55, taper: true, sxR: 0.28, sxF: 0.16, sy: 0.22, sz: 0.6, color: C },
      // front wing (wide, low) + second element + endplates
      { cx: 0, cy: 0.18, cz: 2.78, sx: 2.0, sy: 0.10, sz: 0.45, color: D },
      { cx: 0, cy: 0.28, cz: 2.72, sx: 1.9, sy: 0.07, sz: 0.22, color: C },
      { cx: -1.0, cy: 0.32, cz: 2.75, sx: 0.06, sy: 0.28, sz: 0.5, color: C },
      { cx: 1.0, cy: 0.32, cz: 2.75, sx: 0.06, sy: 0.28, sz: 0.5, color: C },
      // sidepods: coke-bottle taper, wide at the inlets, narrow at the rear
      { cx: -0.72, cy: 0.5, cz: -0.2, taper: true, sxR: 0.4, sxF: 0.55, sy: 0.45, sz: 2.0, color: C },
      { cx: 0.72, cy: 0.5, cz: -0.2, taper: true, sxR: 0.4, sxF: 0.55, sy: 0.45, sz: 2.0, color: C },
      // sidepod inlets (dark)
      { cx: -0.72, cy: 0.52, cz: 0.75, sx: 0.52, sy: 0.3, sz: 0.25, color: D },
      { cx: 0.72, cy: 0.52, cz: 0.75, sx: 0.52, sy: 0.3, sz: 0.25, color: D },
      // engine cover: tapered spine + glossy top highlight + shark fin
      // + a raised spine ridge running back toward the rear wing
      { cx: 0, cy: 0.85, cz: -0.9, taper: true, sxR: 0.55, sxF: 0.35, sy: 0.35, sz: 1.6, color: C },
      { cx: 0, cy: 1.04, cz: -0.9, sx: 0.1, sy: 0.04, sz: 1.5, color: '#ffd9a0' },
      { cx: 0, cy: 1.05, cz: -1.1, sx: 0.08, sy: 0.35, sz: 1.4, color: C },
      { cx: 0, cy: 1.02, cz: -1.95, sx: 0.12, sy: 0.16, sz: 0.9, color: mix(C, '#ffffff', 0.15) },
      // cockpit opening (dark) + driver helmet
      { cx: 0, cy: 0.82, cz: 0.35, sx: 0.6, sy: 0.18, sz: 0.9, color: '#0a0a12' },
      { cx: 0, cy: 0.98, cz: 0.45, sx: 0.34, sy: 0.3, sz: 0.34, color: '#111118' },
      // halo: arc over the cockpit (7 small boxes) + top edge highlight
      { cx: -0.42, cy: 1.02, cz: 0.55, sx: 0.14, sy: 0.12, sz: 0.3, color: D },
      { cx: -0.3, cy: 1.12, cz: 0.72, sx: 0.14, sy: 0.12, sz: 0.3, color: D },
      { cx: 0, cy: 1.16, cz: 0.78, sx: 0.5, sy: 0.12, sz: 0.28, color: D },
      { cx: 0.3, cy: 1.12, cz: 0.72, sx: 0.14, sy: 0.12, sz: 0.3, color: D },
      { cx: 0.42, cy: 1.02, cz: 0.55, sx: 0.14, sy: 0.12, sz: 0.3, color: D },
      { cx: 0, cy: 1.23, cz: 0.78, sx: 0.5, sy: 0.04, sz: 0.28, color: '#4a505e' },
      // mirrors
      { cx: -0.55, cy: 0.95, cz: 0.75, sx: 0.16, sy: 0.08, sz: 0.12, color: D },
      { cx: 0.55, cy: 0.95, cz: 0.75, sx: 0.16, sy: 0.08, sz: 0.12, color: D },
      // suspension arms (thin, chassis to wheels)
      { cx: -0.68, cy: 0.5, cz: 1.85, sx: 0.5, sy: 0.06, sz: 0.12, color: D },
      { cx: 0.68, cy: 0.5, cz: 1.85, sx: 0.5, sy: 0.06, sz: 0.12, color: D },
      { cx: -0.68, cy: 0.52, cz: -1.95, sx: 0.6, sy: 0.06, sz: 0.12, color: D },
      { cx: 0.68, cy: 0.52, cz: -1.95, sx: 0.6, sy: 0.06, sz: 0.12, color: D },
      // REAR WING — layered, never one slab: a dark outline frame peeks out
      // around a 3-panel main plane (thin gaps between the panels), an open
      // DRS slot band, then a darker upper flap stepped forward so its lit
      // top face reads as a second element. Bright strips frame the bottom
      // edge and the flap top; tall endplates carry pale rear-edge strips.
      { cx: 0, cy: 1.02, cz: -2.62, sx: 2.0, sy: 0.62, sz: 0.08, color: '#0a0a10' },
      { cx: -0.64, cy: 1.02, cz: -2.55, sx: 0.58, sy: 0.42, sz: 0.10, color: C },
      { cx: 0, cy: 1.02, cz: -2.55, sx: 0.58, sy: 0.42, sz: 0.10, color: mix(C, '#ffffff', 0.25) },
      { cx: 0.64, cy: 1.02, cz: -2.55, sx: 0.58, sy: 0.42, sz: 0.10, color: C },
      { cx: 0, cy: 0.80, cz: -2.62, sx: 1.9, sy: 0.045, sz: 0.06, color: mix(C, '#ffffff', 0.45) },
      // beam wing (lower element) + its bright top edge
      { cx: 0, cy: 0.68, cz: -2.52, sx: 1.55, sy: 0.10, sz: 0.28, color: D },
      { cx: 0, cy: 0.745, cz: -2.52, sx: 1.55, sy: 0.03, sz: 0.28, color: mix(C, '#ffffff', 0.35) },
      // DRS slot: open dark band between the main plane and the upper flap
      { cx: 0, cy: 1.29, cz: -2.58, sx: 1.72, sy: 0.06, sz: 0.12, color: '#050507' },
      // upper flap (second element, darker) + bright top edge highlight
      { cx: 0, cy: 1.45, cz: -2.48, sx: 1.72, sy: 0.14, sz: 0.10, color: mix(C, '#000000', 0.25) },
      { cx: 0, cy: 1.535, cz: -2.48, sx: 1.72, sy: 0.03, sz: 0.10, color: '#ffd9a0' },
      // endplates (tall, dark) + pale vertical rear-edge strips
      { cx: -0.98, cy: 0.95, cz: -2.55, sx: 0.08, sy: 1.05, sz: 0.55, color: D },
      { cx: 0.98, cy: 0.95, cz: -2.55, sx: 0.08, sy: 1.05, sz: 0.55, color: D },
      { cx: -0.98, cy: 0.95, cz: -2.84, sx: 0.09, sy: 1.05, sz: 0.03, color: '#b9c0cc' },
      { cx: 0.98, cy: 0.95, cz: -2.84, sx: 0.09, sy: 1.05, sz: 0.03, color: '#b9c0cc' },
      // diffuser rear face + rain light: dark housing, bigger glowing lamp
      { cx: 0, cy: 0.18, cz: -2.72, sx: 1.1, sy: 0.22, sz: 0.12, color: D },
      { cx: 0, cy: 0.45, cz: -2.74, sx: 0.42, sy: 0.30, sz: 0.05, color: '#0a0a10' },
      { cx: 0, cy: 0.45, cz: -2.78, sx: 0.34, sy: 0.22, sz: 0.06, color: '#ff2a1a', glow: true }
    ];
  }

  // Wheels: 4 exposed slicks as 8-sided cylinders (axis along local X).
  // Fronts smaller than rears (F1 rears are wider).
  function f1Wheels() {
    var W = '#26262d', HUB = '#23262e', RING = '#d7dce6';
    return [
      { cx: -0.92, cy: 0.36, cz: 1.85, r: 0.36, w: 0.38, color: W, hub: HUB, rim: RING, side: -1 },
      { cx: 0.92, cy: 0.36, cz: 1.85, r: 0.36, w: 0.38, color: W, hub: HUB, rim: RING, side: 1 },
      { cx: -1.08, cy: 0.38, cz: -2.0, r: 0.38, w: 0.48, color: W, hub: HUB, rim: RING, side: -1 },
      { cx: 1.08, cy: 0.38, cz: -2.0, r: 0.38, w: 0.48, color: W, hub: HUB, rim: RING, side: 1 }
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

  // Face shading at night: Phong diffuse from a floodlight key light above
  // and ahead, a glossy specular highlight, and a clearcoat Fresnel term —
  // paint reflects the warm floodlight glow most at glancing angles.
  // normal: [nx,ny,nz] unit-ish axis. cam/centre optional (no specular then).
  function shadeFace(hex, n, glow, cam, centre) {
    if (glow) return hex; // rain light / glowing parts stay full-bright
    var L = [0.35, 1, 0.45];
    var ll = Math.sqrt(L[0] * L[0] + L[1] * L[1] + L[2] * L[2]);
    L = [L[0] / ll, L[1] / ll, L[2] / ll];
    var d = Math.max(0, n[0] * L[0] + n[1] * L[1] + n[2] * L[2]);
    var base;
    if (n[1] > 0.5) base = 1.18;          // top: floodlit
    else if (n[1] < -0.5) base = 0.35;    // bottom: near black
    else if (n[2] > 0.5) base = 0.92;     // front: some light
    else if (n[2] < -0.5) base = 0.62;    // rear: dark
    else base = 0.78;                      // sides
    var f = base * (0.68 + 0.32 * d);
    // ambient occlusion: faces low to the ground read darker
    if (centre && centre[1] < 0.4) f *= 0.62;
    var warm = n[1] > 0.5 ? 0.55 : 0.15;
    var col = CU.shade(hex, f, warm);
    // clearcoat: specular + Fresnel env reflection (needs the camera).
    // Kept SMALL: at night the environment is mostly dark sky, so a strong
    // Fresnel term turns every grazing face into a beige mirror.
    if (cam && centre) {
      var vx = cam.eye[0] - centre[0], vy = cam.eye[1] - centre[1], vz = cam.eye[2] - centre[2];
      var vl = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1;
      vx /= vl; vy /= vl; vz /= vl;
      var ndv = Math.max(0, n[0] * vx + n[1] * vy + n[2] * vz);
      var rx = 2 * d * n[0] - L[0], ry = 2 * d * n[1] - L[1], rz = 2 * d * n[2] - L[2];
      var rdv = Math.max(0, rx * vx + ry * vy + rz * vz);
      var spec = Math.pow(rdv, 28) * 0.5;
      var fres = Math.pow(1 - ndv, 3);
      var env = Math.min(0.25, fres * 0.22 + spec);
      if (env > 0.02) {
        var ec = CU.hexToRgb(col);
        col = CU.rgbToHex(
          ec[0] + (255 - ec[0]) * env * 0.6,
          ec[1] + (205 - ec[1]) * env * 0.6,
          ec[2] + (150 - ec[2]) * env * 0.6);
      }
    }
    return col;
  }

  // Shared local->world transform (rotate about Y by heading, translate).
  function makeXform(rotY, pos) {
    var cos = Math.cos(rotY), sin = Math.sin(rotY);
    return function (p) {
      var x = p[0] * cos + p[2] * sin;
      var z = -p[0] * sin + p[2] * cos;
      return [x + pos[0], p[1] + pos[1], z + pos[2]];
    };
  }
  function faceCentre(pts) {
    var x = 0, y = 0, z = 0;
    for (var i = 0; i < pts.length; i++) { x += pts[i][0]; y += pts[i][1]; z += pts[i][2]; }
    return [x / pts.length, y / pts.length, z / pts.length];
  }

  // Emit the 6 faces of an axis-aligned box (local space) as world quads.
  // box: {cx,cy,cz,sx,sy,sz,color,glow}. rotY: heading. pos: [x,y,z] world.
  // Returns array of {p:[[x,y,z]x4], color, glow, depth} (depth filled later).
  function emitBox(box, rotY, pos, out, cam) {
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
    var xform = makeXform(rotY, pos);
    for (var i = 0; i < faces.length; i++) {
      var f = faces[i];
      // skip the bottom face entirely (never visible, saves overdraw)
      if (f.n[1] < -0.5) continue;
      var pts = [];
      for (var k = 0; k < 4; k++) pts.push(xform(c[f.idx[k]]));
      out.push({
        p: pts,
        color: shadeFace(box.color, f.n, box.glow, cam, faceCentre(pts)),
        glow: !!box.glow,
        depth: 0
      });
    }
  }

  // Emit a tapered prism: rear face sxR wide, front face sxF wide.
  // box: {cx,cy,cz,sxR,sxF,sy,sz,color,glow}. Same face set as emitBox.
  function emitTaperedBox(box, rotY, pos, out, cam) {
    var hy = box.sy / 2, hz = box.sz / 2;
    var cx = box.cx, cy = box.cy, cz = box.cz;
    var hr = box.sxR / 2, hf = box.sxF / 2;
    var c = [
      [cx - hr, cy - hy, cz - hz], [cx + hr, cy - hy, cz - hz],
      [cx + hr, cy + hy, cz - hz], [cx - hr, cy + hy, cz - hz],
      [cx - hf, cy - hy, cz + hz], [cx + hf, cy - hy, cz + hz],
      [cx + hf, cy + hy, cz + hz], [cx - hf, cy + hy, cz + hz]
    ];
    var faces = [
      { idx: [4, 5, 6, 7], n: [0, 0, 1] },
      { idx: [1, 0, 3, 2], n: [0, 0, -1] },
      { idx: [3, 7, 6, 2], n: [0, 1, 0] },
      { idx: [0, 1, 5, 4], n: [0, -1, 0] },
      { idx: [1, 2, 6, 5], n: [1, 0, 0] },
      { idx: [0, 4, 7, 3], n: [-1, 0, 0] }
    ];
    var xform = makeXform(rotY, pos);
    for (var i = 0; i < faces.length; i++) {
      var f = faces[i];
      if (f.n[1] < -0.5) continue;
      var pts = [];
      for (var k = 0; k < 4; k++) pts.push(xform(c[f.idx[k]]));
      out.push({
        p: pts,
        color: shadeFace(box.color, f.n, box.glow, cam, faceCentre(pts)),
        glow: !!box.glow,
        depth: 0
      });
    }
  }

  // Emit an 8-sided cylinder wheel (axis along local X) as world quads:
  // 8 tread faces with sidewall shading + outer cap + hub.
  // w: {cx,cy,cz,r,w,color,hub,side}. Returns the wheel centre (world).
  function emitCylinder(w, rotY, pos, out, cam) {
    var xform = makeXform(rotY, pos);
    var SEG = 8;
    for (var k = 0; k < SEG; k++) {
      var a0 = k / SEG * Math.PI * 2, a1 = (k + 1) / SEG * Math.PI * 2;
      var am = (a0 + a1) / 2;
      var n = [0, Math.cos(am), Math.sin(am)];
      var pts = [
        xform([w.cx - w.w / 2, w.cy + w.r * Math.cos(a0), w.cz + w.r * Math.sin(a0)]),
        xform([w.cx + w.w / 2, w.cy + w.r * Math.cos(a0), w.cz + w.r * Math.sin(a0)]),
        xform([w.cx + w.w / 2, w.cy + w.r * Math.cos(a1), w.cz + w.r * Math.sin(a1)]),
        xform([w.cx - w.w / 2, w.cy + w.r * Math.cos(a1), w.cz + w.r * Math.sin(a1)])
      ];
      out.push({
        p: pts,
        color: shadeFace(w.color, n, false, cam, faceCentre(pts)),
        glow: false,
        depth: 0
      });
    }
    // outer cap (dark tyre face) + silver rim ring + dark hub, on the
    // outward side — the ring is what makes the rear wheels read from behind
    var ox = w.cx + w.side * (w.w / 2 + 0.01);
    var hr = w.r * 0.72;
    var cap = [
      xform([ox, w.cy - hr, w.cz - hr]), xform([ox, w.cy - hr, w.cz + hr]),
      xform([ox, w.cy + hr, w.cz + hr]), xform([ox, w.cy + hr, w.cz - hr])
    ];
    var nrm = [w.side, 0, 0];
    out.push({
      p: cap,
      color: shadeFace(w.color, nrm, false, cam, faceCentre(cap)),
      glow: false, depth: 0
    });
    var oxR = w.cx + w.side * (w.w / 2 + 0.015);
    var hrR = w.r * 0.62;
    var ring = [
      xform([oxR, w.cy - hrR, w.cz - hrR]), xform([oxR, w.cy - hrR, w.cz + hrR]),
      xform([oxR, w.cy + hrR, w.cz + hrR]), xform([oxR, w.cy + hrR, w.cz - hrR])
    ];
    out.push({
      p: ring,
      color: shadeFace(w.rim || w.hub, nrm, false, cam, faceCentre(ring)),
      glow: false, depth: 0
    });
    var ox2 = w.cx + w.side * (w.w / 2 + 0.02);
    var hr2 = w.r * 0.34;
    var hub = [
      xform([ox2, w.cy - hr2, w.cz - hr2]), xform([ox2, w.cy - hr2, w.cz + hr2]),
      xform([ox2, w.cy + hr2, w.cz + hr2]), xform([ox2, w.cy + hr2, w.cz - hr2])
    ];
    out.push({
      p: hub,
      color: shadeFace(w.hub, nrm, false, cam, faceCentre(hub)),
      glow: false, depth: 0
    });
    var cos = Math.cos(rotY), sin = Math.sin(rotY);
    var x = w.cx * cos + w.cz * sin, z = -w.cx * sin + w.cz * cos;
    return [x + pos[0], pos[1] + w.cy, z + pos[2]];
  }

  // Emit a whole F1 car (body + wheels) as world quads.
  // pos: [x,y,z] world of the car centre (ground). heading: radians.
  // cam: optional camera (for specular / Fresnel shading).
  // Returns {faces, wheelWorld} — wheelWorld holds the 4 wheel centres (world)
  // for spray / skid placement.
  function emitCar(color, dark, pos, heading, out, cam) {
    var boxes = global.CAR.f1Boxes(color, dark);
    for (var i = 0; i < boxes.length; i++) {
      var b = boxes[i];
      if (b.taper) emitTaperedBox(b, heading, pos, out, cam);
      else emitBox(b, heading, pos, out, cam);
    }
    var wheels = global.CAR.f1Wheels();
    var wheelWorld = [];
    for (var j = 0; j < wheels.length; j++) {
      wheelWorld.push(emitCylinder(wheels[j], heading, pos, out, cam));
    }
    return { faces: out, wheelWorld: wheelWorld };
  }

  global.CAR.emitBox = emitBox;
  global.CAR.emitTaperedBox = emitTaperedBox;
  global.CAR.emitCylinder = emitCylinder;
  global.CAR.emitCar = emitCar;
  global.CAR.shadeFace = shadeFace;
})(window);
