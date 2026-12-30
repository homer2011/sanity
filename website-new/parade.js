"use strict";
/* The parade on the front page: the members' own characters walk through a landscape.
   index.html starts it with parade(box, { THREE, parse, still }). The characters come from
   /api/runeprofile/characters. No character file is ever changed: the walking is done while drawing.
   A new background: add it to PLACES, with its colours, its sky and what stands in it.
   All of it is inside one function, because other files use names like ridge too. */
const parade = (() => {

/* ---------- Backgrounds ---------- */
// ground and path: colours. haze: what far things fade to. tint: colour of the light on the characters.
// bits: snow, sparks and so on: [how many, colour, size, speed sideways, speed up]
const PLACES = {
  winter: {
    name: "Winter", sky: ["#040814", "#0c2c4a", "#2f86a3"], stars: 90, aurora: ["#22d3ee", "#5eead4"], ground: "#b4d2e2", path: "#8aacc2", haze: "#2a7590", tint: "#e2efff",
    bits: [170, "#ffffff", 0.045, -0.12, -0.42],
    build(s, R) {
      ridge(s, R, -46, 7.2, "#5d8ca6", "#eefaff"); ridge(s, R, -33, 3.2, "#46738d", "#dff3fb");
      scatter(R, 30, -5, -25, (x, z) => pine(s, R, x, z, "#2c6470", "#e6f5fb"));
      scatter(R, 10, -4.4, -12, (x, z) => rock(s, R, x, z, "#a9c6d6"));
    },
  },
  mountains: {
    name: "Mountains", sky: ["#07202f", "#1b7187", "#f2bd7c"], sun: [0.72, "#ffe3ae", 34], stars: 0, ground: "#3f8069", path: "#a08a62", haze: "#5aa0a2", tint: "#fff3e0",
    bits: [26, "#ffe9b0", 0.035, 0.1, 0.05],
    build(s, R) {
      ridge(s, R, -47, 7.6, "#2f7f92", "#d8f6fb"); ridge(s, R, -35, 3.8, "#24687a", "#7fc6cf"); ridge(s, R, -25, 1.6, "#2c6d62");
      scatter(R, 22, -5, -21, (x, z) => pine(s, R, x, z, "#2a6b52"));
      scatter(R, 12, -4.4, -13, (x, z) => rock(s, R, x, z, "#7f9a9c"));
    },
  },
  desert: {
    name: "Desert", sky: ["#2b1546", "#a5486a", "#fbb263"], sun: [0.3, "#fff0c2", 62], stars: 0, ground: "#d8a35a", path: "#b9854a", haze: "#e59a6a", tint: "#fff0dc",
    bits: [60, "#ffdf9e", 0.03, 1.5, 0.03],
    build(s, R) {
      ridge(s, R, -46, 2.4, "#b9744f");
      for (const [x, z, h] of [[-9.5, -34, 5], [-0.5, -42, 6.4], [8, -31, 3.7]]) s.add(new s.T.ConeGeometry(h * 0.95, h, 4, 5), "#e3b266", [x, h / 2 - 0.1, z], [0, 0.62, 0]);
      scatter(R, 13, -5, -18, (x, z) => palm(s, R, x, z));
      scatter(R, 12, -4.4, -16, (x, z) => rock(s, R, x, z, "#c08a55"));
    },
  },
  wild: {
    name: "Wilderness", sky: ["#080406", "#3b0e14", "#a63a20"], stars: 30, ground: "#40353a", path: "#574843", haze: "#6e2620", tint: "#ffe2d6",
    bits: [90, "#ff9a3c", 0.04, 0.12, 0.45],
    build(s, R) {
      ridge(s, R, -47, 4.4, "#4a2a2e"); ridge(s, R, -35, 2.2, "#3c2529");
      // A volcano, with lava down its side
      s.add(new s.T.CylinderGeometry(1.5, 8.2, 6.6, 11, 4), "#4b2f33", [6, 3.2, -38]); s.add(new s.T.CylinderGeometry(1.35, 1.35, 0.1, 11), "#ffb03a", [6, 6.5, -38], null, 1);
      for (const [a, b, w] of [[5.4, 4.2, 0.55], [6.5, 8.4, 0.4]]) for (let i = 0; i < 6; i++) { const at = (k) => [a + (b - a) * k + Math.sin(k * 9) * 0.35, 6.5 - 6 * k, -36.4 + 6.1 * k + 0.12]; const p = at(i / 6), q = at((i + 1) / 6), c = i % 2 ? "#ff7a22" : "#ff9a30"; s.tri([p[0] - w, p[1], p[2]], [q[0] - w, q[1], q[2]], [q[0] + w, q[1], q[2]], c, 1); s.tri([p[0] - w, p[1], p[2]], [q[0] + w, q[1], q[2]], [p[0] + w, p[1], p[2]], c, 1); }
      scatter(R, 9, -5.5, -20, (x, z) => pool(s, R, x, z));
      scatter(R, 17, -4.8, -20, (x, z) => dead(s, R, x, z));
      scatter(R, 14, -4.4, -15, (x, z) => rock(s, R, x, z, "#5b4a4e"));
    },
  },
  castle: {
    name: "Castle", sky: ["#0e3f6b", "#3b93c0", "#c3ebf0"], stars: 0, clouds: 7, ground: "#5a9444", path: "#b09a6c", haze: "#9cccd0", tint: "#ffffff",
    bits: [22, "#fff6c8", 0.035, 0.16, 0.06],
    build(s, R) {
      ridge(s, R, -47, 4.4, "#5f9f8c"); ridge(s, R, -37, 1.9, "#5c9a52");
      castle(s, 3.6, -25);
      scatter(R, 20, -5, -23, (x, z) => Math.abs(x - 3.6) < 5 && z < -14 ? 0 : oak(s, R, x, z));
      scatter(R, 9, -4.4, -12, (x, z) => rock(s, R, x, z, "#9aa39a"));
    },
  },
};

// Spreads things from left to right, so there are no big gaps. They stay behind the walkers.
function scatter(R, n, near, far, make) {
  for (let i = 0; i < n; i++) { const z = near + (far - near) * R() ** 1.3, w = 4 + (9.5 - z) * 0.62; make((((i * 0.618 + R() * 0.12) % 1) * 2 - 1) * w, z); }
}
const around = (R, k) => 1 - k + 2 * k * R();
function pine(s, R, x, z, col, cap) {
  const h = 1.9 * around(R, 0.35), a = R() * 6;
  s.add(new s.T.CylinderGeometry(0.07, 0.1, 0.5, 5), "#5a4030", [x, 0.2, z]);
  for (let i = 0; i < 3; i++) {
    const r = h * (0.36 - i * 0.085), y = 0.35 + h * (0.2 + i * 0.26), H = h * 0.44;
    s.add(new s.T.ConeGeometry(r, H, 7), col, [x, y, z], [0, a + i, 0]);
    if (cap) s.add(new s.T.ConeGeometry(r * 0.62, H * 0.62, 7), cap, [x, y + H * 0.2, z], [0, a + i, 0]);
  }
}
function oak(s, R, x, z) {
  const h = around(R, 0.25), g = ["#3f7a34", "#4b8a3a", "#5a9a40"][R() * 3 | 0];
  s.add(new s.T.CylinderGeometry(0.1 * h, 0.17 * h, 1.1 * h, 6), "#6a4a30", [x, 0.5 * h, z]);
  for (const [a, b, c, r] of [[0, 1.65, 0, 0.72], [-0.5, 1.3, 0.1, 0.5], [0.52, 1.35, -0.1, 0.52]]) s.add(new s.T.IcosahedronGeometry(r * h, 0), g, [x + a * h, b * h, z + c * h], [R() * 3, R() * 3, 0]);
}
function palm(s, R, x, z) {
  const h = 2.1 * around(R, 0.25), d = (R() - 0.5) * 0.9, at = (k) => [x + d * k * k, h * k, z];
  for (let i = 0; i < 4; i++) { const p = at((i + 0.5) / 4); s.add(new s.T.CylinderGeometry(0.07, 0.1, h / 4 + 0.05, 5), i % 2 ? "#8a6238" : "#7a5430", p, [0, 0, -d * (i + 0.5) / 4 * 0.9]); }
  const t = at(1);
  for (let i = 0, o = R(); i < 7; i++) {
    const a = (i + o) / 7 * Math.PI * 2, c = Math.cos(a), b = Math.sin(a), P = (r, y, w) => [t[0] + c * r - b * w, t[1] + y, t[2] + b * r + c * w], col = i % 2 ? "#4f8f45" : "#3f7c3c";
    s.tri(t, P(0.5, 0.2, 0.15), P(0.5, 0.2, -0.15), col); s.tri(P(0.5, 0.2, 0.15), P(1.05, -0.25, 0), P(0.5, 0.2, -0.15), col);
  }
}
function dead(s, R, x, z) {
  const h = 1.7 * around(R, 0.3), col = "#2a1d20", arm = (p, len, tilt, turn, r) => { const c = Math.sin(tilt) * len; s.add(new s.T.CylinderGeometry(r * 0.3, r, len, 4), col, [p[0] + Math.cos(turn) * c / 2, p[1] + Math.cos(tilt) * len / 2, z], [0, 0, -tilt * Math.sign(Math.cos(turn))]); };
  arm([x, 0], h, 0.06, 0, 0.11);
  arm([x, h * 0.45], h * 0.55, 0.8, 0, 0.06); arm([x, h * 0.6], h * 0.5, 0.75, Math.PI, 0.055); arm([x, h * 0.8], h * 0.32, 0.6, 0, 0.04); arm([x + h * 0.2, h * 0.65], h * 0.3, 0.1, 0, 0.035);
}
const rock = (s, R, x, z, col) => { const r = 0.32 * around(R, 0.6); s.add(new s.T.DodecahedronGeometry(r, 0), col, [x, r * 0.3, z], [R() * 3, R() * 3, R()], 0, [1.3, 0.8, 1]); };
function pool(s, R, x, z) {
  const r = 0.9 * around(R, 0.45), n = 9, P = Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2, q = r * around(R, 0.2); return [x + Math.cos(a) * q * 1.7, 0.03, z + Math.sin(a) * q]; });
  P.forEach((p, i) => { const q = P[(i + 1) % n], o = (v, k, y) => [x + (v[0] - x) * k, y, z + (v[2] - z) * k]; s.tri([x, 0.05, z], q, p, i % 2 ? "#ff8a26" : "#ffa838", 1); s.tri(o(p, 1.18, 0.01), p, q, "#5a1f16"); s.tri(o(p, 1.18, 0.01), q, o(q, 1.18, 0.01), "#5a1f16"); });
}
function castle(to, x, z, k = 0.72) {
  const fit = (p) => [x + (p[0] - x) * k, p[1] * k, z + (p[2] - z) * k], s = { T: to.T, add: (g, col, at) => to.add(g, col, fit(at), null, 0, [k, k, k]), tri: (a, b, c, col, glow) => to.tri(fit(a), fit(b), fit(c), col, glow) };
  const T = s.T, wall = "#9aa7ad", dark = "#7f8d95";
  const block = (w, h, d, a, b, c, col = wall) => s.add(new T.BoxGeometry(w, h, d), col, [x + a, b, z + c]);
  const teeth = (w, a, y, c) => { for (let i = 0, n = Math.round(w / 0.55); i < n; i++) if (i % 2 === 0) block(0.4, 0.38, 0.4, a - w / 2 + (i + 0.5) * w / n, y + 0.19, c); };
  const tower = (a, c, r, h, roof) => {
    s.add(new T.CylinderGeometry(r, r * 1.08, h, 9), wall, [x + a, h / 2, z + c]); s.add(new T.CylinderGeometry(r * 1.2, r * 1.2, 0.35, 9), dark, [x + a, h, z + c]);
    s.add(new T.ConeGeometry(r * 1.3, r * 2.1, 9), roof, [x + a, h + r * 1.05 + 0.17, z + c]);
    const y = h + r * 2.1; block(0.06, 1.1, 0.06, a, y + 0.5, c, "#4a4038"); s.tri([x + a, y + 1.05, z + c], [x + a, y + 0.5, z + c], [x + a + 0.95, y + 0.78, z + c], "#22d3ee", 1);
    for (const k of [0.45, 0.75]) block(0.2, 0.5, 0.1, a, h * k, c + r * 1.05, "#23303a");
  };
  block(9, 2.7, 0.8, 0, 1.35, 0); teeth(9, 0, 2.7, 0.2); block(4.2, 4.6, 2.4, 0, 2.3, -1.6, "#a7b3b8"); teeth(4.2, 0, 4.6, -0.6);
  tower(-4.6, 0, 0.95, 4.2, "#1f6f8f"); tower(4.6, 0, 0.95, 4.2, "#1f6f8f"); tower(-1.5, -2.2, 0.75, 6.6, "#17566f"); tower(1.7, -2.4, 0.6, 5.8, "#17566f");
  block(1.7, 2.1, 0.3, 0, 1.05, 0.45, dark); block(1.15, 1.7, 0.2, 0, 0.85, 0.6, "#2b2320");
  for (const a of [-2.9, 2.9]) { block(0.7, 1.3, 0.05, a, 1.6, 0.45, "#0e2134"); block(0.28, 0.7, 0.06, a, 1.65, 0.48, "#fbbf24"); }
}
function ridge(s, R, z, high, col, cap) {
  const n = 26, W = 124, rows = 3, P = [];
  for (let i = 0; i <= n; i++) {
    const top = high * (i % 2 ? 0.62 + 0.38 * R() : 0.2 + 0.4 * R()), x = (i / n - 0.5) * W + (R() - 0.5) * 2.5;
    P.push(Array.from({ length: rows + 1 }, (_, j) => [x + (R() - 0.5) * 1.8 * (j > 0), top * (1 - j / rows) - 0.3 * (j === rows), z + j * high * 0.28 + (R() - 0.5) * 1.6]));
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) {
    const [a, b, c, d] = [P[i][j], P[i][j + 1], P[i + 1][j + 1], P[i + 1][j]], k = cap && !j ? cap : col;
    if ((i + j) % 2) { s.tri(a, b, d, k); s.tri(b, c, d, k === cap && R() > 0.5 ? col : k); } else { s.tri(a, b, c, k === cap && R() > 0.5 ? col : k); s.tri(a, c, d, k); }
  }
}

// Collects triangles with one flat colour each, lit from the top left, as in the game
function sculptor(T, place, R) {
  const pos = [], cols = [], light = new T.Vector3(-0.5, 0.72, 0.48).normalize(), hz = new T.Color(place.haze).convertLinearToSRGB(), c = new T.Color(), out = new T.Color();
  const A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3(), N = new T.Vector3(), q = new T.Vector3();
  const s = {
    T,
    tri(a, b, d, col, glow) {
      A.set(...a); B.set(...b); C.set(...d);
      N.subVectors(B, A).cross(q.subVectors(C, A)).normalize(); if (N.z < -0.001 || (Math.abs(N.z) <= 0.001 && N.y < 0)) N.negate();
      c.set(col).convertLinearToSRGB();
      if (!glow) c.multiplyScalar((0.5 + 0.58 * Math.max(0, N.dot(light))) * around(R, 0.045));
      c.lerp(hz, Math.min(0.72, Math.max(0, (-(A.z + B.z + C.z) / 3 - 5) / 52)) * (glow ? 0.35 : 1));
      out.setRGB(Math.min(1, c.r), Math.min(1, c.g), Math.min(1, c.b), T.SRGBColorSpace);
      for (const p of [A, B, C]) { pos.push(p.x, p.y, p.z); cols.push(out.r, out.g, out.b); }
    },
    add(geo, col, at = [0, 0, 0], turn, glow, scale) {
      const m = new T.Matrix4().compose(new T.Vector3(...at), new T.Quaternion().setFromEuler(new T.Euler(...(turn || [0, 0, 0]))), new T.Vector3(...(scale || [1, 1, 1])));
      const g = geo.index ? geo.toNonIndexed() : geo, p = g.applyMatrix4(m).getAttribute("position"), v = (i) => [p.getX(i), p.getY(i), p.getZ(i)];
      for (let i = 0; i < p.count; i += 3) s.tri(v(i), v(i + 1), v(i + 2), col, glow);
      geo.dispose(); g.dispose();
    },
    mesh() {
      const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new T.Float32BufferAttribute(cols, 3));
      return new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }));
    },
  };
  return s;
}
// The floor, with a path where everybody walks
function floor(s, R, place) {
  const zs = [4.2, 2.6, 1.5, 0.95, 0.1, -1, -2.1, -3.2, -4, -5.4, -7.4, -10, -14, -20, -28, -40, -62], n = 74, W = 124, path = (z) => z <= 0.95 && z >= -3.2;
  const P = zs.map((z) => Array.from({ length: n + 1 }, (_, i) => { const edge = z === 0.95 || z === -3.2; return [((i + (z > -8 ? (R() - 0.5) * 0.6 : 0)) / n - 0.5) * W * (z > -5 ? 0.42 : 1), path(z) ? 0 : (R() - 0.35) * Math.min(0.5, 0.05 + Math.max(0, -z - 4) * 0.02), z + (edge ? (R() - 0.5) * 0.45 : 0)]; }));
  for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [P[j][i], P[j][i + 1], P[j + 1][i + 1], P[j + 1][i]], col = path(zs[j]) && path(zs[j + 1]) ? place.path : place.ground;
    if ((i + j) % 2) { s.tri(a, b, d, col); s.tri(b, c, d, col); } else { s.tri(a, b, c, col); s.tri(a, c, d, col); }
  }
}
// The sky is a flat picture behind it. h: where the ground starts
function sky(g, W, H, h, p, R) {
  const f = g.createLinearGradient(0, 0, 0, h * 1.04); p.sky.forEach((c, i) => f.addColorStop(i / (p.sky.length - 1), c)); g.fillStyle = f; g.fillRect(0, 0, W, H);
  const u = H / 520;
  for (let i = 0; i < p.stars; i++) { g.globalAlpha = 0.25 + 0.6 * R(); g.fillStyle = "#fff"; const r = (0.6 + R()) * u; g.fillRect(R() * W, R() ** 1.4 * h * 0.8, r * 1.4, r * 1.4); }
  if (p.aurora) { g.globalCompositeOperation = "lighter"; p.aurora.forEach((c, k) => { for (let x = 0; x < W; x += 5 * u) { const t = x / W * 7 + k * 2.1, y = h * (0.34 + 0.1 * k) + Math.sin(t) * 26 * u + Math.sin(t * 2.7) * 9 * u, l = (100 + 45 * Math.sin(t * 1.9 + 1)) * u, a = g.createLinearGradient(0, y - l, 0, y); a.addColorStop(0, c + "00"); a.addColorStop(0.85, c); a.addColorStop(1, c + "00"); g.globalAlpha = 0.13 + 0.09 * Math.sin(t * 3.3); g.fillStyle = a; g.fillRect(x, y - l, 5 * u + 1, l); } }); g.globalCompositeOperation = "source-over"; }
  g.globalAlpha = 1;
  if (p.sun) { const [x, c, r] = p.sun, X = x * W, Y = h * 0.62, a = g.createRadialGradient(X, Y, r * u * 0.6, X, Y, r * u * 7); a.addColorStop(0, c + "aa"); a.addColorStop(1, c + "00"); g.fillStyle = a; g.fillRect(0, 0, W, h * 1.1); g.fillStyle = c; g.beginPath(); for (let i = 0; i < 14; i++) g.lineTo(X + Math.cos(i / 7 * Math.PI) * r * u, Y + Math.sin(i / 7 * Math.PI) * r * u); g.fill(); }
  for (let i = 0; i < (p.clouds || 0); i++) { const X = (i + R() * 0.7) / p.clouds * W, Y = h * (0.12 + 0.4 * R()), k = (26 + 26 * R()) * u; for (const [a, b, r, q] of [[-1.3, 0.12, 0.62, "#dff3f6"], [1.25, 0.16, 0.55, "#d3ecf1"], [0, 0, 1, "#f4fcfd"]]) { g.globalAlpha = 0.8; g.fillStyle = q; g.beginPath(); for (let j = 0; j < 8; j++) g.lineTo(X + a * k + Math.cos(j / 4 * Math.PI) * k * r * 1.5, Y + b * k + Math.sin(j / 4 * Math.PI) * k * r * 0.52); g.fill(); } }
  g.globalAlpha = 1;
}

/* ---------- The walk ---------- */
// The files are one stiff pose without bones. Below the hip the left and right side swing, and the body sways along.
function walking(mat, u, layered) {
  mat.onBeforeCompile = (s) => {
    s.uniforms.uStep = u;
    s.vertexShader = (layered ? "attribute float aLayer;\n" : "") + "uniform float uStep;\n" + s.vertexShader
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        float low = clamp((0.72 - position.y) / 0.72, 0.0, 1.0), side = clamp(position.x / 0.09, -1.0, 1.0);
        transformed.z += sin(uStep) * side * low * 0.24;
        transformed.y += max(0.0, cos(uStep) * side) * low * 0.07;
        transformed.x += sin(uStep) * clamp(position.y / 1.5, 0.0, 1.4) * 0.025;`)
      // Worn items sit slightly inside the armour, as in index.html
      .replace("#include <project_vertex>", "#include <project_vertex>" + (layered ? "\nmvPosition.z += min(aLayer, 6.0) * 0.022;\ngl_Position = projectionMatrix * mvPosition;" : ""));
  };
  mat.customProgramCacheKey = () => "parade" + layered;
}
// One download, read bit by bit, so the first members walk before the last ones are here
async function* characters() {
  const r = await fetch(API + "/runeprofile/characters");
  if (!r.ok) throw new Error(r.status + " for the characters");
  const from = r.body.getReader(); let have = new Uint8Array(0);
  const take = async (n) => {
    while (have.length < n) { const { done, value } = await from.read(); if (done) throw new Error("The characters stopped halfway"); const all = new Uint8Array(have.length + value.length); all.set(have); all.set(value, have.length); have = all; }
    const part = have.slice(0, n); have = have.slice(n); return part.buffer;
  };
  const size = new DataView(await take(4)).getUint32(0, true), list = JSON.parse(new TextDecoder().decode(await take(size)));
  yield list.length;
  for (const c of list) { const file = await take(c.size); if (c.name !== "NonClannie") yield { ...c, file }; }
}

return async function (box, { THREE, parse, still }) {
  // Nothing is asked before somebody scrolls near it
  await new Promise((ok) => { const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); ok(); } }, { rootMargin: "500px" }); io.observe(box); });
  const feed = characters(), count = (await feed.next()).value;
  if (!count) throw new Error("No characters yet");

  const view = $(".par-v", box), tag = $(".par-n", box), gl = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" }), cv = gl.domElement;
  gl.setPixelRatio(Math.min(devicePixelRatio, 2));
  cv.className = "par-c"; cv.setAttribute("role", "img"); view.insertBefore(cv, tag);
  const crowd = new THREE.Scene(), cam = new THREE.PerspectiveCamera(20, 1, 0.1, 120);
  cam.position.set(0, 1.75, 9.5); cam.lookAt(0, 1.22, -1); cam.updateMatrixWorld();

  /* The background is drawn once, as a picture. Only the characters are drawn again and again. */
  const ids = Object.keys(PLACES), built = {}; let now = ids[Math.random() * ids.length | 0], back = null, W = 0, H = 0;
  const horizon = () => { const v = new THREE.Vector3(0, 0, -62).project(cam); return (1 - v.y) / 2; };
  const place = (id) => built[id] ??= (() => { const R = rng(ids.indexOf(id) * 71 + 9), s = sculptor(THREE, PLACES[id], R), sc = new THREE.Scene(); floor(s, R, PLACES[id]); PLACES[id].build(s, R); sc.add(s.mesh()); return sc; })();
  const paint = (fade) => {
    const c = document.createElement("canvas"), g = c.getContext("2d"); c.className = "par-b"; c.width = cv.width; c.height = cv.height;
    sky(g, c.width, c.height, horizon() * c.height, PLACES[now], rng(ids.indexOf(now) + 3));
    gl.render(place(now), cam); g.drawImage(cv, 0, 0);
    const old = back; back = c; view.insertBefore(c, cv);
    if (old && fade && !still) c.animate([{ opacity: 0 }, { opacity: 1 }], 1400).onfinish = () => old.remove(); else old?.remove();
  };

  /* Snow, sparks, dust */
  const bitsG = new THREE.BufferGeometry(), bitsM = new THREE.PointsMaterial({ transparent: true, opacity: 0.85, depthWrite: false }), bits = new THREE.Points(bitsG, bitsM), MAX = 170, at = new Float32Array(MAX * 3), way = Float32Array.from({ length: MAX }, () => 0.6 + Math.random() * 0.8);
  for (let i = 0; i < MAX; i++) at.set([(Math.random() - 0.5) * 18, Math.random() * 4.4, 1.5 - Math.random() * 9], i * 3);
  bitsG.setAttribute("position", new THREE.BufferAttribute(at, 3)); bits.frustumCulled = false; crowd.add(bits);
  const drift = (d, t) => {
    const [n, , , vx, vy] = PLACES[now].bits;
    for (let i = 0; i < n; i++) { const k = i * 3; at[k] += (vx * way[i] + Math.sin(t * 0.8 + i) * 0.12) * d; at[k + 1] += vy * way[i] * d; if (at[k] > 9) at[k] -= 18; if (at[k] < -9) at[k] += 18; if (at[k + 1] < 0) at[k + 1] += 4.4; if (at[k + 1] > 4.4) at[k + 1] -= 4.4; }
    bitsG.attributes.position.needsUpdate = true;
  };

  /* The members. Everybody has a place in one of three rows; the middle of the picture fills up first. */
  const shade = document.createElement("canvas"); shade.width = shade.height = 64;
  { const g = shade.getContext("2d"), a = g.createRadialGradient(32, 32, 4, 32, 32, 31); a.addColorStop(0, "#0009"); a.addColorStop(1, "#0000"); g.fillStyle = a; g.fillRect(0, 0, 64, 64); }
  const shadeM = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shade), transparent: true, depthWrite: false }), shadeG = new THREE.PlaneGeometry(1.1, 0.8).rotateX(-Math.PI / 2);
  const ROWS = 3, per = Math.ceil(count / ROWS), all = []; let gap = 1.3;
  const spots = Array.from({ length: per * ROWS }, (_, i) => ({ row: i % ROWS, k: Math.floor(i / ROWS) })).sort((a, b) => Math.abs(a.k - (per - 1) / 2) - Math.abs(b.k - (per - 1) / 2) || a.row - b.row);
  const tint = () => { const c = PLACES[now].tint, [, col, size] = PLACES[now].bits; for (const w of all) for (const m of w.mats) m.color.set(c); bitsM.color.set(col); bitsM.size = size; bitsG.setDrawRange(0, PLACES[now].bits[0]); };
  const join = async (c) => {
    const root = await parse(c.file); root.updateMatrixWorld(true);
    const w = { name: c.name, rsn: c.rsn, ...spots[all.length], g: new THREE.Group(), body: new THREE.Group(), step: { value: Math.random() * 6 }, pace: 0.94 + Math.random() * 0.12, mats: [], h: 1.5 };
    root.traverse((o) => {
      if (!o.isMesh) return;
      const g = o.geometry.clone().applyMatrix4(o.matrixWorld), layered = !!g.getAttribute("aLayer"); o.geometry.dispose();
      for (const from of [o.material].flat()) { const m = from.clone(); walking(m, w.step, layered); w.mats.push(m); }
      const mesh = new THREE.Mesh(g, Array.isArray(o.material) ? w.mats.slice(-o.material.length) : w.mats.at(-1)); mesh.frustumCulled = false; w.body.add(mesh);
    });
    w.h = Math.min(2.1, new THREE.Box3().setFromObject(w.body).max.y);
    w.x = ((w.k - (per - 1) / 2) + w.row / ROWS) * gap; w.g.rotation.y = Math.PI / 2 - 0.55; w.g.position.z = -w.row * 1.1;
    w.g.add(new THREE.Mesh(shadeG, shadeM), w.body); crowd.add(w.g); all.push(w);
  };

  /* Drawing */
  const wide = (z) => (9.5 - z) * Math.tan(Math.PI / 18) * cam.aspect, v = new THREE.Vector3();
  let on = !still, seen = true, picked = null, mouse = null, last = 0, raf = 0, since = 0, chosen = false, gone = false;
  const spot = (w, y) => { v.set(w.g.position.x, y, w.g.position.z).project(cam); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; };
  const find = (x, y) => { let best = null; for (const w of all) { if (!w.g.visible) continue; const [X, top] = spot(w, w.h), [, low] = spot(w, 0), r = (low - top) * 0.2; if (Math.abs(X - x) < r && y > top - 8 && y < low + 6 && (!best || w.row < best.row)) best = w; } return best; };
  const label = () => {
    if (mouse) picked = find(...mouse);
    if (picked && !picked.g.visible) picked = null;
    tag.hidden = !picked; cv.style.cursor = picked && mouse ? "pointer" : "";
    if (!picked) return;
    const [x, y] = spot(picked, picked.h), t = nameOf(picked.name);
    if (tag.textContent !== t) { tag.textContent = t; tag.href = link(picked.name); }
    const half = tag.offsetWidth / 2 + 6; tag.style.transform = `translate(${Math.max(half, Math.min(W - half, x))}px, ${Math.max(40, y - 6)}px) translate(-50%, -100%)`;
  };
  const draw = (d = 0, t = 0) => {
    // Few characters or a very wide screen: more room between them, so nobody jumps into view
    const span = per * gap;
    for (const w of all) {
      w.x += d * 0.72; if (w.x > span / 2) w.x -= span; if (w.x < -span / 2) w.x += span;
      w.g.position.x = w.x; w.g.visible = Math.abs(w.x) < wide(w.g.position.z) + 1.4;
      w.step.value += d * 6.8 * w.pace; w.body.position.y = Math.abs(Math.cos(w.step.value)) * 0.035;
    }
    if (d) drift(d, t);
    gl.render(crowd, cam); label();
  };
  const fit = () => {
    const w = view.clientWidth, h = view.clientHeight; if (!w || !h || (w === W && h === H)) return;
    W = w; H = h; gl.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix();
    const was = gap; gap = Math.max(1.3, (wide(-2.2) * 2 + 3) / per); for (const m of all) m.x *= gap / was;
    paint(); draw();
  };

  /* Buttons */
  const seg1 = $(".par-p", box), btn = $(".par-s", box);
  seg1.innerHTML = ids.map((id) => `<button data-p="${id}">${PLACES[id].name}</button>`).join("");
  const show = (id) => { now = id; since = 0; for (const b of seg1.children) b.setAttribute("aria-pressed", b.dataset.p === id); tint(); if (W) { paint(true); draw(); } };
  seg1.onclick = (e) => { const b = e.target.closest("button"); if (b) { chosen = true; show(b.dataset.p); } };
  const text = () => { btn.textContent = on ? "Pause" : "Walk"; btn.hidden = false; };
  btn.onclick = () => { on = !on; text(); }; text();
  $(".par-t", box).hidden = false;

  /* A mouse shows the name and a click opens the profile. A finger shows the name, which is a link. */
  const where = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  cv.onpointermove = (e) => { if (e.pointerType === "mouse") { mouse = where(e); label(); } };
  cv.onpointerleave = (e) => { if (e.pointerType === "mouse") { mouse = null; picked = null; label(); } };
  cv.onclick = (e) => { const w = find(...where(e)); if (e.pointerType === "mouse") { if (w) location.hash = link(w.name).slice(1); } else { picked = w; label(); } };

  show(now); fit();
  const ro = new ResizeObserver(fit); ro.observe(view);
  const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; }); io.observe(view);
  const tick = (t) => {
    raf = requestAnimationFrame(tick);
    const real = (t - last) / 1000, d = Math.min(0.06, real); if (d < 0.015) return; last = t;
    if (!seen || !on || !all.length) return;
    // Another background now and then, until somebody chooses one
    since += Math.min(1, real); if (!chosen && since > 25) show(ids[(ids.indexOf(now) + 1) % ids.length]);
    draw(d, t / 1000);
  };
  raf = requestAnimationFrame(tick);
  const close = () => {
    if (gone) return; gone = true; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); feed.return();
    for (const sc of [crowd, ...Object.values(built)]) sc.traverse((o) => { o.geometry?.dispose(); [o.material].flat().forEach((m) => m?.dispose()); });
    gl.dispose(); gl.forceContextLoss();
  };

  const say = () => { const n = all.length; $(".par-l", box).textContent = `${n} ${n === 1 ? "member" : "members"} in their own gear`; cv.setAttribute("aria-label", `${n} members of Sanity walk by in their own gear`); };
  (async () => {
    try { for await (const c of feed) { if (gone || !box.isConnected) return close(); try { await join(c); } catch (e) { console.warn("The character of " + c.name + " could not be drawn", e); continue; } tint(); say(); if (!on) draw(); } } catch (e) { console.warn(e); }
    if (!all.length && box.isConnected) { close(); box.outerHTML = PHOTO; }
  })();
  return close;
};
})();
