"use strict";
/* Low-poly landscapes in the style of the game, drawn in the browser. One theme per kind of event. */
const TH = {
  ice: { sky: ["#7db7d2", "#e6f3f5"], far: ["#9dc4d4", "#d2e7ed"], mid: ["#4a829f", "#9fc9d9", "#f8fcfd"], near: ["#a3c7d6", "#ffffff"], ink: "#0d2530" },
  ember: { sky: ["#350b0a", "#e36a2b"], far: ["#96331b", "#cd5a2c"], mid: ["#35130f", "#812f1d"], near: ["#17110e", "#3d2a20"], ink: "#fff1e0" },
  sun: { sky: ["#f5b33c", "#ffe7ab"], far: ["#eca24f", "#f8c97f"], mid: ["#b7672f", "#eba358"], near: ["#6e3819", "#c0713a"], ink: "#361a09" },
  grass: { sky: ["#86c39d", "#ebf2c9"], far: ["#8ab98d", "#bedaa5"], mid: ["#376c4b", "#80ae66"], near: ["#183a29", "#457545"], ink: "#0e2619" },
  autumn: { sky: ["#c95f2c", "#f9d596"], far: ["#c8743c", "#e7a35c"], mid: ["#6f2f1c", "#b75f2e"], near: ["#32170f", "#6f3a20"], ink: "#fff3e0" },
  blood: { sky: ["#250812", "#a93347"], far: ["#5e1a2b", "#8f2d40"], mid: ["#2f0c18", "#671d30"], near: ["#17090d", "#3a1620"], ink: "#ffe9ea" },
  night: { sky: ["#12142a", "#4d5c8f"], far: ["#2c3760", "#47568a"], mid: ["#191f3c", "#364270"], near: ["#0d1020", "#232a4a"], ink: "#e9edff" },
  stone: { sky: ["#6a5b4a", "#cbb999"], far: ["#8c7b65", "#b5a185"], mid: ["#4b3f33", "#837058"], near: ["#231c17", "#4d4035"], ink: "#fff6e6" },
  gold: { sky: ["#e79f27", "#f8cb68"], far: ["#dd9526", "#f0b548"], mid: ["#c98019", "#e8a636"], near: ["#a86510", "#d18d26"], ink: "#2b1704" },
};
const WIKI = "https://oldschool.runescape.wiki/images/thumb/";
const art = (file, w = 600) => { const f = encodeURIComponent(file).replace(/\(/g, "%28").replace(/\)/g, "%29").replace(/'/g, "%27"); return `${WIKI}${f}/${w}px-${f}`; };
const rng = (s) => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, k) => { const x = rgb(a), y = rgb(b); return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, "0")).join(""); };

// One mountain row: a mesh of triangles, each lit from the top left
function ridge(R, W, H, y0, amp, n, rows, [dark, light, cap], tilt) {
  const P = [], dx = W * 1.12 / n;
  for (let j = 0; j <= rows; j++) P.push([]);
  for (let i = 0; i <= n; i++) {
    const f = i / n, top = y0 - amp * (i % 2 ? 0.6 + 0.4 * R() : 0.4 * R()) * (1 - tilt + tilt * f);
    for (let j = 0; j <= rows; j++) P[j].push([-0.06 * W + i * dx + (R() - 0.5) * dx * 0.5, top + (H + 4 - top) * (j / rows) + (j && j < rows ? (R() - 0.5) * H * 0.05 : 0), R() * dx * 0.9]);
  }
  let s = "";
  const tri = (a, b, c, j) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let N = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(...N) * (N[2] < 0 ? -1 : 1) || 1; N = N.map((q) => q / l);
    const k = Math.max(0, Math.min(1, 0.42 - 0.75 * N[0] - 0.45 * N[1] + 0.12 * N[2]));
    let col = mix(dark, light, k); if (cap && !j) col = mix(col, cap, k > 0.4 ? 0.85 : 0.3);
    s += `<path d="M${a[0] | 0} ${a[1] | 0}L${b[0] | 0} ${b[1] | 0}L${c[0] | 0} ${c[1] | 0}z" fill="${col}" stroke="${col}"/>`;
  };
  for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) {
    const a = P[j][i], b = P[j][i + 1], c = P[j + 1][i + 1], d = P[j + 1][i];
    if ((i + j) % 2) { tri(a, b, d, j); tri(b, c, d, j); } else { tri(a, b, c, j); tri(a, c, d, j); }
  }
  return s;
}
let sid = 0;
// Returns the part behind the boss and the part in front of it
function scene(name, seed = 1, W = 1600, H = 700, tilt = 0.6) {
  const t = TH[name], R = rng(seed * 977), id = "sky" + ++sid, n = Math.max(5, Math.round(W / H * 6)) | 1;
  const svg = (c, x) => `<svg class="land ${c}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice" aria-hidden="true" stroke-width=".8">${x}</svg>`;
  return [
    svg("back", `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${t.sky[0]}"/><stop offset=".8" stop-color="${t.sky[1]}"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#${id})"/>${ridge(R, W, H, H * 0.72, H * 0.42, n, 3, t.far, tilt)}${ridge(R, W, H, H * 0.86, H * 0.34, n + 2, 3, t.mid, tilt)}`),
    svg("front", ridge(R, W, H, H * 0.97, H * 0.13, n + 4, 2, t.near, 0.2)),
  ];
}
