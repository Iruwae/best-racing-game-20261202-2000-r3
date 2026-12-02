// math3d.js — hand-written 3D math: vectors, matrices, perspective camera.
// No libraries. All code below is original, written for Lumen Night GP.
(function (global) {
  'use strict';

  // ---------- vectors (plain [x, y, z] arrays) ----------
  function v3(x, y, z) { return [x || 0, y || 0, z || 0]; }
  function vadd(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function vsub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function vscale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
  function vdot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function vcross(a, b) {
    return [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0]
    ];
  }
  function vlen(a) { return Math.sqrt(vdot(a, a)); }
  function vnorm(a) {
    var l = vlen(a);
    return l > 1e-9 ? vscale(a, 1 / l) : [0, 0, 0];
  }
  function vlerp(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  }

  // ---------- 4x4 matrices, column-major Float64 arrays of 16 ----------
  function matIdentity() {
    return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  }
  // out = a * b (column-major, applies b first, then a)
  function matMul(a, b) {
    var o = new Array(16);
    for (var c = 0; c < 4; c++) {
      for (var r = 0; r < 4; r++) {
        var s = 0;
        for (var k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
        o[c * 4 + r] = s;
      }
    }
    return o;
  }
  // transform a point (x,y,z,1) by matrix m -> [x,y,z,w]
  function matPoint(m, p) {
    var x = p[0], y = p[1], z = p[2];
    return [
      m[0] * x + m[4] * y + m[8] * z + m[12],
      m[1] * x + m[5] * y + m[9] * z + m[13],
      m[2] * x + m[6] * y + m[10] * z + m[14],
      m[3] * x + m[7] * y + m[11] * z + m[15]
    ];
  }
  // rotation about Y axis (heading). angle in radians, +angle turns +Z toward +X.
  function matRotY(a) {
    var c = Math.cos(a), s = Math.sin(a);
    return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1];
  }
  // translation matrix
  function matTranslate(x, y, z) {
    return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
  }

  global.M3 = {
    v3: v3, vadd: vadd, vsub: vsub, vscale: vscale, vdot: vdot,
    vcross: vcross, vlen: vlen, vnorm: vnorm, vlerp: vlerp,
    matIdentity: matIdentity, matMul: matMul, matPoint: matPoint,
    matRotY: matRotY, matTranslate: matTranslate
  };
})(window);

// math3d.js (part 2) — camera: lookAt view matrix, perspective projection,
// and the project() helper that turns a world point into screen pixels.
(function (global) {
  'use strict';
  var M = global.M3;

  // View matrix: camera at eye, looking at target, with up vector.
  function lookAt(eye, target, up) {
    var f = M.vnorm(M.vsub(target, eye));       // forward
    var r = M.vnorm(M.vcross(f, up));           // right
    var u = M.vcross(r, f);                     // true up
    // rows: right, up, -forward; translation = -dot(axis, eye)
    return [
      r[0], u[0], -f[0], 0,
      r[1], u[1], -f[1], 0,
      r[2], u[2], -f[2], 0,
      -M.vdot(r, eye), -M.vdot(u, eye), M.vdot(f, eye), 1
    ];
  }

  // Perspective projection. fovY in radians. Returns clip matrix.
  function perspective(fovY, aspect, near, far) {
    var f = 1 / Math.tan(fovY / 2);
    var nf = 1 / (near - far);
    return [
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far + near) * nf, -1,
      0, 0, 2 * far * near * nf, 0
    ];
  }

  // Build a camera object. eye/target/up are [x,y,z] arrays.
  function makeCamera(eye, target, up, fovY, aspect, width, height) {
    var view = lookAt(eye, target, up);
    var proj = perspective(fovY, aspect, 0.5, 900);
    return {
      eye: eye, view: view, proj: proj,
      viewProj: M.matMul(proj, view),
      width: width, height: height
    };
  }

  // Project a world point to screen pixels.
  // Returns {x, y, depth} or null when behind the camera / outside the frustum.
  function project(cam, p) {
    var c = M.matPoint(cam.viewProj, p);
    if (c[3] <= 0.01) return null;              // behind camera
    var nx = c[0] / c[3], ny = c[1] / c[3];
    if (nx < -1.25 || nx > 1.25 || ny < -1.25 || ny > 1.25) return null;
    return {
      x: (nx + 1) * 0.5 * cam.width,
      y: (1 - ny) * 0.5 * cam.height,
      depth: c[3]
    };
  }

  // Project without frustum culling (for points that may sit just off-screen).
  function projectLoose(cam, p) {
    var c = M.matPoint(cam.viewProj, p);
    if (c[3] <= 0.01) return null;
    var nx = c[0] / c[3], ny = c[1] / c[3];
    return {
      x: (nx + 1) * 0.5 * cam.width,
      y: (1 - ny) * 0.5 * cam.height,
      depth: c[3]
    };
  }

  // Distance from the camera eye to a point (used for painter sorting).
  function eyeDepth(cam, p) {
    var d = M.vsub(p, cam.eye);
    return M.vlen(d);
  }

  M.lookAt = lookAt;
  M.perspective = perspective;
  M.makeCamera = makeCamera;
  M.project = project;
  M.projectLoose = projectLoose;
  M.eyeDepth = eyeDepth;
})(window);
