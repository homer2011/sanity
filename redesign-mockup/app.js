"use strict";
const M = window.MOCK, E = M.ev;
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const main = $("#main"), tip = $("#tip");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const num = (n) => Math.round(n).toLocaleString("en-GB");
const dec = (n) => (Math.round(n * 10) / 10).toLocaleString("en-GB", { minimumFractionDigits: 1 });
const gp = (v) => v >= 1e9 ? (v / 1e9).toFixed(2).replace(/0$/, "") + "B" : v >= 1e7 ? Math.round(v / 1e6) + "M" : (v / 1e6).toFixed(1).replace(".0", "") + "M";
const F = (o) => new Intl.DateTimeFormat("en-GB", o);
const day = F({ day: "numeric", month: "short", year: "numeric" }), dayT = F({ day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }), wk = F({ weekday: "short", hour: "2-digit", minute: "2-digit" }), long = F({ weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
const ago = (t) => { const h = (M.made - t) / 36e5; return h < 1 ? "just now" : h < 24 ? Math.floor(h) + " h ago" : h < 24 * 14 ? Math.floor(h / 24) + (h < 48 ? " day ago" : " days ago") : day.format(t); };
const byName = Object.fromEntries(Object.values(M.profiles).flatMap((p) => [[p.name.toLowerCase(), p.key], [p.rsn.toLowerCase(), p.key]]));
const who = (n) => byName[String(n).toLowerCase()] ? `<a class="who" href="#player/${byName[String(n).toLowerCase()]}">${esc(n)}</a>` : `<span class="who">${esc(n)}</span>`;
const ico = (id, alt = "") => id ? `<img class="ico" src="https://static.runelite.net/cache/item/icon/${id}.png" alt="${esc(alt)}" width="36" height="32" loading="lazy">` : `<span class="ico none" aria-hidden="true"></span>`;
const TC = { 29: "var(--t1)", 30: "var(--t2)", 31: "var(--t3)" };
const team = Object.fromEntries(E.teams.map((t) => [t.id, t]));
const dot = (id) => `<i class="dot" style="background:${TC[id]}"></i>`;
const out = '<svg class="out" viewBox="0 0 10 10" width="9" aria-hidden="true"><path d="M3 1h6v6M9 1 1 9" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>';

// The clan's own record of a drop: its number, and the picture or Discord post behind it
function proof(r) {
  const s = r.s;
  if (!s) return (r.pet || (r.v || 0) >= 2.5e6) ? '<span class="proof missing">Not submitted</span>' : "";
  const st = /approved/i.test(s.st) ? "" : '<span class="wait">waiting for review</span>';
  if (!s.url) return `<span class="proof">#${s.id} <span class="faint">picture expired</span>${st}</span>`;
  return `<a class="proof" href="${esc(s.url)}" target="_blank" rel="noopener">#${s.id} ${s.kind === "post" ? "Discord post" : "Screenshot"} ${out}</a>${st}`;
}

/* ---------- Posters ---------- */
// Theme and boss per past event. The boss is only decoration, picked by hand.
const POSTER = { 25: ["sun", "Sol Heredit"], 24: ["ice", "Duke Sucellus"], 22: ["sun", "The Hueycoatl"], 20: ["ice", "Amoxliatl"], 19: ["autumn", "Araxxor"], 18: ["sun", "TzKal-Zuk"], 17: ["grass", "Alchemical Hydra (serpentine)"], 16: ["blood", "Verzik Vitur"], 15: ["ice", "Ice demon"], 14: ["sun", "The Leviathan"], 13: ["grass", "Zulrah (serpentine)"], 12: ["stone", "Corporeal Beast"], 11: ["autumn", "Tumeken's Warden"], 10: ["sun", "Nex"], 9: ["night", "The Nightmare"], 8: ["ice", "Corporeal Beast (Christmas)"], 7: ["blood", "Corrupted Hunllef"], 6: ["sun", "TzTok-Jad"], 5: ["grass", "Great Olm"], 4: ["ice", "Vorkath"], 3: ["sun", "General Graardor"], 2: ["sun", "Kree'arra"], 1: ["stone", "Commander Zilyana"] };
const file = (n) => n.replace(/ /g, "_") + ".png";
const boss = (n, w, c = "boss") => `<img class="${c}" src="${art(file(n), w)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">`;
const poster = (w) => {
  const [th, b] = POSTER[w.id] || ["stone", "Corporeal Beast"], [back, front] = scene(th, w.id, 300, 440, 0.1);
  let [n, d] = w.n.replace(/^Sanity /, "").split(" - "); if (!d) { d = n.match(/\d{4}$/)?.[0] || ""; n = n.replace(/ \d{4}$/, ""); }
  return `<li class="post" style="--ink:${TH[th].ink}">${back}${boss(b, 400)}${front}<div class="post-t"><h3>${esc(n)}</h3><span>${esc(d)}</span></div><p class="post-w"><span>Winner</span><b>${esc(w.t)}</b></p></li>`;
};
const COUNT = `<div class="count" role="timer" aria-label="Time until the event">${["days", "hours", "min", "sec"].map((u) => `<div><b data-u="${u}">0</b><span>${u}</span></div>`).join("")}</div>`;
function countdown() {
  const tick = () => {
    if (!$("[data-u]")) return clearInterval(iv);
    const s = Math.max(0, Math.floor((M.next.start - Date.now()) / 1000));
    const v = { days: Math.floor(s / 86400), hours: Math.floor(s / 3600) % 24, min: Math.floor(s / 60) % 60, sec: s % 60 };
    for (const k in v) $(`[data-u=${k}]`).textContent = k === "days" ? v[k] : String(v[k]).padStart(2, "0");
  };
  const iv = setInterval(tick, 1000); tick();
}
function nextPoster(cls, tag, links) {
  const [back, front] = scene("ice", 7);
  return `<section class="poster ${cls}" style="--ink:${TH.ice.ink}">${back}${boss("Vorkath", 1200, "boss fly")}${front}
    <div class="wrap poster-in"><p class="lead">Next event</p><${tag} class="huge">${esc(M.next.name)}</${tag}>
      <p class="when">${long.format(M.next.start)} until ${long.format(M.next.end)}, your time</p>${COUNT}${links}</div></section>`;
}
function podium() {
  const o = [E.teams[1], E.teams[0], E.teams[2]], mx = E.teams[0].pts;
  return `<ol class="podium">${o.map((t) => { const i = E.teams.indexOf(t); return `<li style="--c:${TC[t.id]};--h:${t.pts / mx}" class="p${i + 1}"><div class="pod-n"><b>${esc(t.name)}</b><span>${t.done} of 25 tiles</span></div><div class="pod-b"><strong>${t.pts}</strong><span>${["1st", "2nd", "3rd"][i]}</span></div></li>`; }).join("")}</ol>`;
}

/* ---------- Front page ---------- */
function home() {
  const p = M.potm.rank[0], f = E.fun, [gb, gf] = scene("gold", 3, 1600, 560, 0.2);
  main.innerHTML = `
  ${nextPoster("", "h1", '<div class="row"><a class="btn" href="#event">Replay the last event</a><a class="btn ghost" href="#events">All events</a></div>')}

  <section class="band"><div class="wrap">
    <div class="sec-h"><h2>${esc(E.name)}</h2><a href="#event">Open the event</a></div>
    <div class="last-in">${podium()}
      <ul class="facts">
        <li>${ico(f.val.icon)}<div><span>Most valuable drop, ${gp(f.val.v * 1e6)}</span><b>${esc(f.val.item)}</b>${f.val.who.map(who).join(" and ")}</div></li>
        <li>${ico(f.grind.i)}<div><span>Longest grind, ${dec(f.grind.h)} hours</span><b>${num(f.grind.kc)} ${esc(f.grind.boss)}</b>${who(f.grind.who)}</div></li>
        <li>${ico(E.tiles[f.last.i].ic)}<div><span>Last tile, ${dec((E.end - f.last.t) / 36e5)} hours before the end</span><b>${esc(E.tiles[f.last.i].n)}</b>${esc(team[f.last.team].name)}</div></li>
      </ul>
    </div></div>
  </section>

  <section class="potm" style="--ink:${TH.gold.ink}">${gb}${gf}
    <div class="wrap potm-in">
      <div class="potm-txt"><p class="lead">Player of the month</p><h2 class="huge">${esc(p.name)}</h2>
        <p class="big">${dec(p.ehb)}<span>EHB in December, ${p.ac.map(esc).join(" and ")} together</span></p>
        <ul class="mini">${M.potm.bosses.map((b) => `<li>${ico(b.i)}<b>${num(b.kc)}</b><span>${esc(b.n)}</span></li>`).join("")}</ul></div>
      <div class="model" data-model="${esc(p.ac[1] || p.ac[0])}"><p class="model-note">Loading character</p><button class="model-pause" hidden></button></div>
      <div class="chase"><h3>Most EHB this month</h3><ol class="rank">${M.potm.rank.map((r) => `<li><div><span>${who(r.name)}</span><b>${dec(r.ehb)}</b></div><div class="track"><i style="width:${r.ehb / p.ehb * 100}%"></i></div></li>`).join("")}</ol>
        <h3>Member of the month</h3><p class="motm">${esc(M.motm)}</p><p>Chosen by the council</p></div>
    </div>
  </section>

  <section class="band"><div class="wrap">
    <div class="sec-h"><h2>Hall of fame</h2><a href="#events">All ${M.winners.length} winners</a></div>
    <ul class="wall six">${M.winners.slice(0, 6).map(poster).join("")}</ul></div>
  </section>
  <section class="photo"><img src="https://sanityosrs.com/icons/homepage.png" alt="Sanity members together in the game" loading="lazy"></section>`;
  countdown();
}
function eventsPage() {
  const [back, front] = scene("ember", 5);
  main.innerHTML = `${nextPoster("short", "h1", "")}
  <section class="poster short" style="--ink:${TH.ember.ink}">${back}${boss("Yama", 900)}${front}
    <div class="wrap poster-in"><p class="lead">Last event</p><h2 class="huge">${esc(E.name.replace("Sanity ", ""))}</h2><p class="when">${long.format(E.start)} until ${long.format(E.end)}</p><div class="row"><a class="btn" href="#event">Replay the event</a></div></div></section>
  <section class="band"><div class="wrap"><div class="sec-h"><h2>Hall of fame</h2><span class="faint">${M.winners.length} winners since June 2020</span></div><ul class="wall">${M.winners.map(poster).join("")}</ul></div></section>`;
  countdown();
}

/* ---------- Event page ---------- */
const ev = { t: E.end, sel: "all", tile: null, play: false, speed: 1, luck: E.teams[0].id, sort: "pts" };
const EV_TABS = [["board", "Board"], ["ehb", "EHB"], ["mvp", "MVP"], ["luck", "Luck"], ["fun", "Fun stats"]];
function stateAt(t) {
  const st = {};
  for (const tm of E.teams) st[tm.id] = { raw: Array(25).fill(0), pts: 0, done: 0 };
  for (const d of E.drops) { if (d.t > t) break; const s = st[d.team]; if (s) for (const i of d.tiles) s.raw[i] += E.tiles[i].type === "Points" ? d.ip : 1; }
  for (const tm of E.teams) E.tiles.forEach((x, i) => { if (x.type !== "KC" && st[tm.id].raw[i] >= x.need) { st[tm.id].pts += x.pts; st[tm.id].done++; } });
  return st;
}
function eventPage(tab = "board") {
  const [back, front] = scene("ember", 5);
  main.innerHTML = `
  <section class="poster page" style="--ink:${TH.ember.ink}">${back}${boss("Yama", 900)}${front}<div class="wrap poster-in"><h1 class="huge">${esc(E.name.replace("Sanity ", ""))}</h1><p class="when">${long.format(E.start)} until ${long.format(E.end)}</p>
    <dl class="figs"><div><dt>Players</dt><dd>${E.players.length}</dd></div><div><dt>Drops</dt><dd>${E.drops.length}</dd></div><div><dt>Kills</dt><dd>${num(E.totKc)}</dd></div><div><dt>Hours bossed</dt><dd>${num(E.totH)}</dd></div></dl></div></section>
  <div class="wrap body"><nav class="tabs" aria-label="Event pages">${EV_TABS.map(([k, n]) => `<a href="#event/${k}" ${k === tab ? 'aria-current="page"' : ""}>${n}</a>`).join("")}</nav>
  <div id="tab"></div></div>`;
  ({ board: tBoard, ehb: tEhb, mvp: tMvp, luck: tLuck, fun: tFun }[tab] || tBoard)($("#tab"));
}
function tBoard(el) {
  const W = E.end - E.start;
  el.innerHTML = `
  <div class="board-l">
    <div>
      <div class="seg" role="group" aria-label="Team shown on the board"><button data-sel="all">All teams</button>${E.teams.map((t) => `<button data-sel="${t.id}">${dot(t.id)}${esc(t.name)}</button>`).join("")}</div>
      <div class="board">${E.tiles.map((x, i) => `<button class="tile" data-i="${i}" aria-label="${esc(x.n)}, ${x.pts} points">
        <span class="t-img">${x.img ? `<img src="${esc(x.img)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.outerHTML=this.dataset.f" data-f="${esc(ico(x.ic))}">` : ico(x.ic)}</span>
        <span class="t-n">${esc(x.n)}</span><span class="t-p">${x.pts}</span>
        <span class="t-b">${x.type === "KC" ? '<em>KC tile</em>' : E.teams.map((t) => `<i data-b="${t.id}"><s style="background:${TC[t.id]}"></s></i>`).join("")}</span></button>`).join("")}</div>
    </div>
    <aside class="board-s"><ol class="live"></ol><div class="tile-d"></div></aside>
  </div>
  <div class="tl">
    <button class="btn tl-play">Play the event</button>
    <div class="tl-mid">
      <div class="tl-now"><b></b><span></span></div>
      <div class="tl-bar"><svg viewBox="0 0 1000 36" preserveAspectRatio="none" aria-hidden="true">${E.teams.map((t, k) => `<line x1="0" x2="1000" y1="${6 + k * 12}" y2="${6 + k * 12}" class="lane"/>`).join("")}${E.compl.map((c) => `<rect x="${(c.t - E.start) / W * 1000 - 2}" y="${E.teams.findIndex((t) => t.id === c.team) * 12 + 1}" width="4" height="10" style="fill:${TC[c.team]}"/>`).join("")}</svg><i class="tl-cur"></i>
      <input type="range" min="0" max="1000" step="1" aria-label="Moment in the event"></div>
      <p class="faint">Each mark is a finished tile, one row per team.</p>
    </div>
    <div class="seg small" role="group" aria-label="Speed">${[1, 2, 4].map((s) => `<button data-sp="${s}">${s}x</button>`).join("")}</div>
  </div>`;
  const range = $("input[type=range]", el);
  for (const i of new Set(E.drops.map((d) => d.icon))) if (i) new Image().src = `https://static.runelite.net/cache/item/icon/${i}.png`;
  let prev = null;
  const paint = () => {
    const st = stateAt(ev.t), ord = [...E.teams].sort((a, b) => st[b.id].pts - st[a.id].pts);
    $$(".tile", el).forEach((b) => {
      const i = +b.dataset.i, x = E.tiles[i];
      if (x.type === "KC") return;
      const shown = ev.sel === "all" ? E.teams : [team[ev.sel]];
      $$("[data-b]", b).forEach((bar) => { const id = +bar.dataset.b, on = shown.some((t) => t.id === id); bar.hidden = !on; const r = Math.min(1, st[id].raw[i] / x.need); bar.firstChild.style.width = r * 100 + "%"; bar.classList.toggle("full", r >= 1); });
      const full = shown.filter((t) => st[t.id].raw[i] >= x.need);
      b.classList.toggle("done", ev.sel !== "all" && full.length > 0);
      b.classList.toggle("lit", full.length > 0);
      b.style.setProperty("--c", ev.sel === "all" ? "var(--line2)" : TC[ev.sel]);
      if (prev && ev.play) for (const t of shown) if (st[t.id].raw[i] >= x.need && prev[t.id].raw[i] < x.need) b.animate([{ boxShadow: `0 0 0 3px ${getComputedStyle(document.documentElement).getPropertyValue(TC[t.id].slice(4, -1))}` }, { boxShadow: "0 0 0 0 transparent" }], { duration: 700 });
      b.setAttribute("aria-pressed", ev.tile === i);
    });
    $(".live", el).innerHTML = ord.map((t, i) => `<li><span class="pl">${i + 1}</span><div><b>${dot(t.id)}${esc(t.name)}</b><span class="faint">${st[t.id].done} of 25 tiles</span></div><span class="pts">${st[t.id].pts}</span></li>`).join("");
    const f = (ev.t - E.start) / W;
    $(".tl-cur", el).style.left = f * 100 + "%"; range.value = f * 1000;
    $(".tl-now b", el).textContent = ev.t >= E.end ? "End of the event" : wk.format(ev.t);
    $(".tl-now span", el).textContent = ev.t >= E.end ? "" : dec((ev.t - E.start) / 36e5) + " hours in";
    $(".tl-play", el).textContent = ev.play ? "Pause" : ev.t >= E.end ? "Play the event" : "Continue";
    detail(); prev = st;
  };
  let shownKey = "";
  const detail = () => {
    const d = $(".tile-d", el);
    if (ev.tile == null) {
      const L = E.drops.filter((x) => x.t <= ev.t).slice(-6).reverse(), k = "f" + L.map((x) => x.id); if (k === shownKey) return; shownKey = k;
      d.innerHTML = `<h3>${ev.t >= E.end ? "Last drops" : "Drops just now"}</h3><ul class="feed">${L.map((x) => `<li>${ico(x.icon)}<div><b>${esc(x.item)}</b><span>${dot(x.team)}${x.who.map(who).join(", ")}</span></div><a class="proof" href="${esc(x.url)}" target="_blank" rel="noopener">#${x.id} ${out}</a></li>`).join("") || "<li>No drops yet.</li>"}</ul>`;
      return;
    }
    const x = E.tiles[ev.tile], L = E.drops.filter((q) => q.t <= ev.t && q.tiles.includes(ev.tile)), k = "t" + ev.tile + L.length; if (k === shownKey) return; shownKey = k;
    d.innerHTML = `<div class="tile-h"><h3>${esc(x.n)}</h3><button class="link" data-close>Close</button></div><p class="faint">${esc(x.d)}, ${x.pts} points</p>` + (x.type === "KC" ? "<p>This tile counts kills. The current site does not add kill tiles to the score, so it stays empty here too.</p>" : E.teams.map((t) => { const l = L.filter((q) => q.team === t.id), r = l.reduce((s, q) => s + (x.type === "Points" ? q.ip : 1), 0); return `<div class="td-t"><b>${dot(t.id)}${esc(t.name)}<span>${Math.min(r, x.need)} of ${x.need}${x.type === "Points" ? " points" : ""}</span></b><ul class="feed">${l.map((q) => `<li>${ico(q.icon)}<div><b>${esc(q.item)}</b><span>${q.who.map(who).join(", ")}, ${wk.format(q.t)}</span></div><a class="proof" href="${esc(q.url)}" target="_blank" rel="noopener">#${q.id} ${out}</a></li>`).join("") || '<li class="faint">Nothing yet</li>'}</ul></div>`; }).join(""));
  };
  const marks = () => { $$("[data-sel]", el).forEach((b) => b.setAttribute("aria-pressed", String(ev.sel) === b.dataset.sel)); $$("[data-sp]", el).forEach((b) => b.setAttribute("aria-pressed", ev.speed === +b.dataset.sp)); };
  el.onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.sel) { ev.sel = b.dataset.sel === "all" ? "all" : +b.dataset.sel; prev = null; }
    else if (b.dataset.sp) ev.speed = +b.dataset.sp;
    else if ("close" in b.dataset) ev.tile = null;
    else if (b.dataset.i) ev.tile = ev.tile === +b.dataset.i ? null : +b.dataset.i;
    else if (b.classList.contains("tl-play")) { ev.play = !ev.play; if (ev.play) { if (ev.t >= E.end) { ev.t = E.start; prev = null; } last = 0; requestAnimationFrame(step); } }
    marks(); paint();
  };
  range.oninput = () => { ev.play = false; ev.t = E.start + range.value / 1000 * W; prev = null; paint(); };
  let last = 0;
  const step = (now) => { // the whole event in about 25 seconds at normal speed
    if (!ev.play || !el.isConnected) { ev.play = false; return; }
    if (last && now - last < 45) return requestAnimationFrame(step);
    if (last) ev.t = Math.min(E.end, ev.t + (now - last) / 25000 * W * ev.speed);
    last = now; if (ev.t >= E.end) ev.play = false; paint(); if (ev.play) requestAnimationFrame(step);
  };
  marks(); paint();
}
function tEhb(el) {
  const P = [...E.players].sort((a, b) => b.ehb - a.ehb), mx = P[0].ehb;
  el.innerHTML = `<section class="panel"><div class="sec-h"><h2>Hours bossed per team</h2><span class="legend">${E.teams.map((t) => `<span>${dot(t.id)}${esc(t.name)}</span>`).join("")}</span></div><div class="chart" id="ch"></div></section>
  <section><div class="sec-h"><h2>Hours per player</h2><span class="faint">Main and alts added together</span></div><ol class="bars">${P.slice(0, 20).map((p) => `<li><span class="b-n">${dot(p.team)}${who(p.name)}</span><span class="track"><i style="width:${p.ehb / mx * 100}%;background:${TC[p.team]}"></i></span><b>${dec(p.ehb)}</b><span class="b-i">${p.top.slice(0, 3).map((b) => `<span data-tip="${esc(b.n)}: ${num(b.kc)} KC, ${dec(b.h)} hours">${ico(b.i, b.n)}</span>`).join("")}</span></li>`).join("")}</ol></section>`;
  const box = $("#ch");
  const draw = () => {
    if (!box.isConnected) return ro.disconnect();
    const w = box.clientWidth, h = 300, narrow = w < 560, L = 38, R = narrow ? 12 : 130, T = 12, Bm = 28, max = 350, n = E.ts.length - 1;
    const x = (i) => L + (w - L - R) * i / n, y = (v) => T + (h - T - Bm) * (1 - v / max);
    const tk = [], d0 = new Date(E.start); d0.setMinutes(0, 0, 0); for (let t = +d0; t <= E.end; t += 36e5) if (t >= E.start && new Date(t).getHours() % (narrow ? 24 : 12) === 0) tk.push(t);
    box.innerHTML = `<svg width="${w}" height="${h}" role="img" aria-label="Hours bossed over time. ${E.teams.map((t) => t.name + " ended on " + t.ehb).join(", ")}.">
      ${[0, 100, 200, 300].map((v) => `<line x1="${L}" x2="${w - R}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join("")}
      ${tk.map((t) => `<text x="${x((t - E.start) / (E.end - E.start) * n)}" y="${h - 8}" text-anchor="middle">${wk.format(t)}</text>`).join("")}
      ${E.teams.map((t) => `<path d="M${E.series[t.id].map((v, i) => x(i).toFixed(1) + " " + y(v).toFixed(1)).join("L")}" fill="none" stroke-width="2" stroke-linejoin="round" style="stroke:${TC[t.id]}"/><circle cx="${x(n)}" cy="${y(t.ehb)}" r="4" style="fill:${TC[t.id]}"/>${narrow ? "" : `<text x="${x(n) + 10}" y="${y(t.ehb) + 4}" class="lbl">${esc(t.name)}</text>`}`).join("")}
      <line class="cross" y1="${T}" y2="${h - Bm}" hidden/><rect x="${L}" y="${T}" width="${w - L - R}" height="${h - T - Bm}" fill="transparent"/></svg>`;
    const s = $("svg", box), cr = $(".cross", s);
    s.onpointermove = (e) => { const r = s.getBoundingClientRect(), i = Math.max(0, Math.min(n, Math.round((e.clientX - r.left - L) / (w - L - R) * n))); cr.removeAttribute("hidden"); cr.setAttribute("x1", x(i)); cr.setAttribute("x2", x(i)); showTip(`<b>${wk.format(E.ts[i])}</b>` + [...E.teams].sort((a, b) => E.series[b.id][i] - E.series[a.id][i]).map((t) => `<span>${dot(t.id)}${esc(t.name)} <b>${dec(E.series[t.id][i])}</b></span>`).join(""), e); };
    s.onpointerleave = () => { cr.setAttribute("hidden", ""); tip.hidden = true; };
  };
  const ro = new ResizeObserver(draw); ro.observe(box);
}
function tMvp(el) {
  const draw = () => {
    const P = [...E.players].sort((a, b) => b[ev.sort] - a[ev.sort]).slice(0, 25), H = [["pts", "Tile points"], ["drops", "Drops"], ["ehb", "EHB"]];
    el.innerHTML = `<p class="note">Points of a tile are shared between the people in the drop, as on the current site.</p><div class="scroll"><table><thead><tr><th>#</th><th>Player</th><th>Team</th>${H.map(([k, n]) => `<th class="r"><button data-s="${k}" ${ev.sort === k ? 'aria-pressed="true"' : ""}>${n}</button></th>`).join("")}<th>Most time at</th></tr></thead><tbody>${P.map((p, i) => `<tr><td class="faint">${i + 1}</td><td>${who(p.name)}</td><td class="nw">${dot(p.team)}${esc(team[p.team].name)}</td><td class="r n">${dec(p.pts)}</td><td class="r n">${p.drops}</td><td class="r n">${p.ehb ? dec(p.ehb) : "not recorded"}</td><td class="nw">${p.top[0] ? ico(p.top[0].i) + esc(p.top[0].n) : ""}</td></tr>`).join("")}</tbody></table></div>`;
  };
  el.onclick = (e) => { const b = e.target.closest("[data-s]"); if (b) { ev.sort = b.dataset.s; draw(); } };
  draw();
}
function tLuck(el) {
  const sum = (l) => l.rows.reduce((s, r) => s + r.due - r.h, 0);
  const draw = () => {
    const l = E.luck.find((x) => x.team === ev.luck), R = l.rows.map((r) => ({ ...r, d: r.due - r.h })).sort((a, b) => b.d - a.d), mx = Math.max(...E.luck.flatMap((q) => q.rows.map((r) => Math.abs(r.due - r.h))));
    el.innerHTML = `<div class="luck-t">${E.teams.map((t) => { const q = E.luck.find((x) => x.team === t.id), s = sum(q); return `<button data-l="${t.id}" aria-pressed="${ev.luck === t.id}"><span>${dot(t.id)}${esc(t.name)}</span><b>${s > 0 ? "+" : ""}${dec(s)} h</b><em>${s >= 0 ? "Luckier than average" : "Unluckier than average"}</em></button>`; }).join("")}</div>
    <p class="note">Hours their drops were worth, minus hours they spent, until the tile was finished. First version: it leans towards lucky, because counting stops at the drop that finishes a tile. Tiles without a known drop rate are left out.</p>
    <ol class="div">${R.map((r) => `<li data-tip="${esc(E.tiles[r.i].n)}: ${r.got} ${r.got === 1 ? "drop" : "drops"}, ${r.exp} expected. ${dec(r.h)} hours spent."><span class="b-n">${ico(E.tiles[r.i].ic)}${esc(E.tiles[r.i].n)}${r.done ? "" : ' <span class="faint">not finished</span>'}</span><span class="axis"><i class="${r.d >= 0 ? "pos" : "neg"}" style="width:${Math.abs(r.d) / mx * 50}%"></i></span><b>${r.d > 0 ? "+" : ""}${dec(r.d)} h</b></li>`).join("")}</ol>`;
  };
  el.onclick = (e) => { const b = e.target.closest("[data-l]"); if (b) { ev.luck = +b.dataset.l; draw(); } };
  draw();
}
function tFun(el) {
  const f = E.fun, L = E.luck.flatMap((l) => l.rows.map((r) => ({ ...r, team: l.team, d: r.due - r.h }))), hi = [...L].sort((a, b) => b.d - a.d)[0], lo = [...L].sort((a, b) => a.d - b.d)[0], mx = E.bosses[0].h;
  const it = (i, big, sub, by) => `<li>${ico(i)}<div><h3>${sub}</h3><p>${big}</p><span>${by}</span></div></li>`;
  el.innerHTML = `<ul class="fun">
    ${it(f.grind.i, `${num(f.grind.kc)} ${esc(f.grind.boss)}`, "Longest grind", `${who(f.grind.who)}, ${dec(f.grind.h)} hours`)}
    ${it(f.val.icon, esc(f.val.item), "Most valuable drop", `${f.val.who.map(who).join(" and ")}, ${gp(f.val.v * 1e6)}`)}
    ${it(E.tiles[hi.i].ic, esc(E.tiles[hi.i].n), "Luckiest tile", `${dot(hi.team)}${esc(team[hi.team].name)}, ${dec(hi.d)} hours ahead`)}
    ${it(E.tiles[lo.i].ic, esc(E.tiles[lo.i].n), "Driest tile", `${dot(lo.team)}${esc(team[lo.team].name)}, ${dec(-lo.d)} hours behind`)}
    ${it(E.tiles[f.first.i].ic, esc(E.tiles[f.first.i].n), "First tile", `${dot(f.first.team)}${esc(team[f.first.team].name)}, after ${num((f.first.t - E.start) / 6e4)} minutes`)}
    ${it(E.tiles[f.last.i].ic, esc(E.tiles[f.last.i].n), "Last tile", `${dot(f.last.team)}${esc(team[f.last.team].name)}, ${dec((E.end - f.last.t) / 36e5)} hours before the end`)}
    ${it(null, `${f.most.n} bosses`, "Most places visited", `${who(f.most.who)}`)}
    ${it(null, `${f.busy.n} drops in one hour`, "Busiest hour", `${wk.format(E.start + f.busy.h * 36e5)}`)}
  </ul>
  <section><div class="sec-h"><h2>Where the time went</h2><span class="faint">Top 10 of ${E.nBoss} bosses</span></div><ol class="bars">${E.bosses.map((b) => `<li><span class="b-n">${ico(b.i)}${esc(b.n)}</span><span class="track"><i style="width:${b.h / mx * 100}%"></i></span><b>${dec(b.h)} h</b><span class="b-i faint">${num(b.kc)} KC</span></li>`).join("")}</ol></section>`;
}

/* ---------- Profile ---------- */
const PR_TABS = [["overview", "Overview"], ["events", "Events"], ["bosses", "Bosses"], ["log", "Collection log"], ["pbs", "PBs"]];
const pr = { f: "all", by: "h", span: "all", tab: 0 };
const ROLE = { "Council": "M12 3 4 6v6c0 5 3.5 7.5 8 9 4.5-1.5 8-4 8-9V6z", "Mentor": "M3 8l9-4 9 4-9 4zM7 10.5V16c3 2.5 7 2.5 10 0v-5.5", "Event host": "M5 21V4h13l-3 4 3 4H5" };
// Backdrop: the boss a member hunted most outside the raids. A member could also pick their own.
const BACKDROP = { Ilija: ["grass", "Zulrah (serpentine)"], Jamal77771: ["blood", "Corrupted Hunllef"], DoctorChest: ["ember", "Yama"], M4g3: ["night", "Nex"] };
const BOSS_ART = { "Theatre of Blood": "Verzik Vitur", "Theatre of Blood HM": "Verzik Vitur", "Chambers of Xeric": "Great Olm", "Chambers of Xeric CM": "Great Olm", "Tombs of Amascut": "Tumeken's Warden", "Tombs of Amascut expert": "Tumeken's Warden", "Zulrah": "Zulrah (serpentine)", "Araxxor": "Araxxor", "Yama": "Yama", "Nex": "Nex", "Cerberus": "Cerberus", "The Corrupted Gauntlet": "Corrupted Hunllef" };
function player(key, tab = "overview") {
  const p = M.profiles[key] || M.profiles.Ilija;
  const [th, bs] = BACKDROP[p.key] || ["stone", "Corporeal Beast"], [back, front] = scene(th, p.key.length + 4, 1600, 560, 0.5);
  main.innerHTML = `
  <section class="poster prof" style="--ink:${TH[th].ink}">${back}${boss(bs, 900)}${front}
    <div class="wrap prof-in">
      <div class="prof-t">
        <h1 class="huge">${esc(p.name)}</h1>
        <p class="rk">${esc(p.rank)}<span>${num(p.pts)} points</span></p>
        <div class="roles">${Object.entries(ROLE).map(([n, d]) => `<span data-tip="${n} (example)" tabindex="0" aria-label="${n}, example"><svg viewBox="0 0 24 24"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg></span>`).join("")}</div>
        <dl class="kv"><div><dt>Account</dt><dd>${esc(p.type)}${p.alts.length ? ", also " + p.alts.map(esc).join(" and ") : ""}</dd></div><div><dt>Joined</dt><dd>${day.format(p.join)}</dd></div><div><dt>Total level</dt><dd>${num(p.lvl)}</dd></div><div><dt>Combat achievements</dt><dd>${esc(p.ca || "None yet")}</dd></div><div><dt>Clan diary</dt><dd>${p.dt ? esc(p.dt) + ", " + p.dp + " points" : "Not started"}</dd></div></dl>
        <a class="btn ghost" href="https://www.runeprofile.com/${encodeURIComponent(p.rsn)}" target="_blank" rel="noopener">Open on RuneProfile</a>
      </div>
      <div class="model" data-model="${esc(p.rsn)}"><p class="model-note">Loading character</p><button class="model-pause" hidden></button></div>
    </div>
  </section>
  <div class="wrap body">
    <dl class="figs wide"><div><dt>EHB, all time</dt><dd>${num(p.ehb)}</dd></div><div><dt>EHB in 2026</dt><dd>${num(p.yehb)}</dd></div><div><dt>Collection log</dt><dd>${num(p.clog[0])}<small> of ${num(p.clog[1])}</small></dd></div><div><dt>Clan drops</dt><dd>${num(p.nDrops)}</dd></div></dl>
    <nav class="tabs" aria-label="Profile pages">${PR_TABS.map(([k, n]) => `<a href="#player/${p.key}/${k}" ${k === tab ? 'aria-current="page"' : ""}>${n}</a>`).join("")}</nav>
    <div id="tab"></div>
    <div class="pick"><span class="faint">Example profiles</span>${Object.values(M.profiles).map((q) => `<a href="#player/${q.key}/${tab}" ${q === p ? 'aria-current="page"' : ""}>${esc(q.name)}</a>`).join("")}</div>
  </div>`;
  ({ overview: pOver, events: pEvents, bosses: pBosses, log: pLog, pbs: pPbs }[tab] || pOver)($("#tab"), p);
}
const tags = (r) => (r.pet ? '<em class="tag pet">Pet</em>' : "") + (r.clog ? '<em class="tag">New in log</em>' : "");
function pOver(el, p) {
  const FL = { all: ["All", () => 1], val: ["Valuable drops", (r) => r.v >= 1e6], log: ["Collection log", (r) => r.clog || r.pet], link: ["With proof", (r) => r.s && r.s.url] };
  const key = "Frame colours as in RuneLite: orange from 1M, pink from 10M. Yellow is a pet.";
  const draw = () => {
    const R = p.rows.filter(FL[pr.f][1]), mb = p.bosses[0].h;
    el.innerHTML = `<section class="top5"><div class="sec-h"><h2>Top bosses</h2><a href="#player/${p.key}/bosses">All ${p.nb}</a></div><ol class="cards">${p.bosses.slice(0, 5).map((b) => `<li><div class="c-art">${BOSS_ART[b.n] ? boss(BOSS_ART[b.n], 400, "") : ico(b.i)}</div><b>${num(b.h)}<small> EHB</small></b><span>${esc(b.n)}</span><em>${num(b.kc)} KC</em></li>`).join("")}</ol></section>
    <div class="cols p"><section><div class="sec-h"><h2>Latest drops and log items</h2></div>
      <div class="seg small" role="group" aria-label="Filter">${Object.entries(FL).map(([k, [n]]) => `<button data-f="${k}" aria-pressed="${pr.f === k}">${n}</button>`).join("")}</div><p class="faint">${key}</p>
      <ul class="drops">${R.slice(0, 14).map((r) => `<li class="${r.pet ? "pet" : r.v >= 1e7 ? "v3" : r.v >= 1e6 ? "v2" : ""}">${ico(r.icon)}<div class="d-main"><b>${esc(r.item)}</b><span>${ago(r.t)}${r.s && r.s.team.length > 1 ? ", with " + r.s.team.filter((x) => x.toLowerCase() !== p.name.toLowerCase()).map(who).join(", ") : ""} ${tags(r)}</span></div><span class="val">${r.v ? gp(r.v) : ""}</span><div class="d-end">${proof(r)}</div></li>`).join("") || '<li class="empty">Nothing here yet.</li>'}</ul></section>
      <aside><section><div class="sec-h"><h2>Collection log</h2></div><ol class="rank">${p.tabs.map((t) => `<li><div><span>${esc(t.n)}</span><b>${t.o} <small>of ${t.t}</small></b></div><div class="track thin"><i style="width:${t.o / t.t * 100}%"></i></div></li>`).join("")}</ol></section></aside></div>`;
  };
  el.onclick = (e) => { const b = e.target.closest("[data-f]"); if (b) { pr.f = b.dataset.f; draw(); } };
  draw();
}
function pEvents(el, p) {
  const v = p.ev;
  el.innerHTML = (v ? `<section class="panel"><div class="sec-h"><h2>${esc(E.name)}</h2><a href="#event">Open event</a></div>
    <p>${dot(v.team)}${esc(v.tn)}, place ${v.place} of ${E.teams.length}</p>
    <dl class="figs wide"><div><dt>MVP place</dt><dd>${v.mvp}<small> of ${E.players.length}</small></dd></div><div><dt>Tile points</dt><dd>${dec(v.pts)}</dd></div><div><dt>Drops</dt><dd>${v.drops}</dd></div><div><dt>Hours bossed</dt><dd>${dec(v.ehb)}</dd></div></dl>
    <h3>Where the time went</h3><ol class="bars">${v.top.map((b) => `<li><span class="b-n">${ico(b.i)}${esc(b.n)}</span><span class="track"><i style="width:${b.h / v.top[0].h * 100}%"></i></span><b>${dec(b.h)} h</b><span class="b-i faint">${num(b.kc)} KC</span></li>`).join("")}</ol></section>` : `<p class="note">${esc(p.name)} did not play the Iron Bingo.</p>`)
    + `<section><div class="sec-h"><h2>Events won</h2></div>${p.wins.length ? `<ul class="hof">${p.wins.map((w) => `<li><b>${esc(w.t)}</b><span>${esc(w.n)}</span></li>`).join("")}</ul>` : '<p class="note">No wins in the hall of fame under this name.</p>'}</section>`;
}
function pBosses(el, p) {
  const draw = () => {
    const y = pr.span === "y", hk = y ? "yh" : "h", kk = y ? "ykc" : "kc", key = pr.by === "h" ? hk : kk, B = p.bosses.filter((b) => b[key] > 0).sort((a, b) => b[key] - a[key]).slice(0, 20), mx = B[0]?.[key] || 1;
    el.innerHTML = `<div class="row"><div class="seg small" role="group" aria-label="Sort by"><button data-by="h" aria-pressed="${pr.by === "h"}">Most EHB</button><button data-by="kc" aria-pressed="${pr.by === "kc"}">Most kills</button></div><div class="seg small" role="group" aria-label="Period"><button data-sp="all" aria-pressed="${!y}">All time</button><button data-sp="y" aria-pressed="${y}">2026</button></div></div>
    <ol class="bars">${B.map((b) => `<li><span class="b-n">${ico(b.i)}${esc(b.n)}</span><span class="track"><i style="width:${b[key] / mx * 100}%"></i></span><b>${pr.by === "h" ? dec(b[hk]) + " h" : num(b[kk])}</b><span class="b-i faint">${pr.by === "h" ? num(b[kk]) + " KC" : dec(b[hk]) + " h"}</span></li>`).join("") || '<li class="empty">No kills in this period.</li>'}</ol>`;
  };
  el.onclick = (e) => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.by) pr.by = b.dataset.by; if (b.dataset.sp) pr.span = b.dataset.sp; draw(); };
  draw();
}
function pLog(el, p) {
  const draw = () => { const t = p.tabs[pr.tab]; el.innerHTML = `<div class="seg small" role="group" aria-label="Log section">${p.tabs.map((x, i) => `<button data-t="${i}" aria-pressed="${i === pr.tab}">${esc(x.n)} ${x.o}/${x.t}</button>`).join("")}</div><ul class="log">${t.pages.map((g) => `<li class="${g.o === g.t ? "full" : ""}"><span>${esc(g.n)}</span><b>${g.o}/${g.t}</b><div class="track thin"><i style="width:${g.o / g.t * 100}%"></i></div></li>`).join("")}</ul>`; };
  el.onclick = (e) => { const b = e.target.closest("[data-t]"); if (b) { pr.tab = +b.dataset.t; draw(); } };
  draw();
}
function pPbs(el, p) {
  el.innerHTML = p.pbs.length ? `<p class="note">Best approved time per boss and team size, newest first. ${p.npb} in total.</p><div class="scroll"><table><thead><tr><th>Boss</th><th>Size</th><th class="r">Time</th><th>With</th><th>Date</th><th>Proof</th></tr></thead><tbody>${p.pbs.map((b) => `<tr><td>${esc(b.b)}</td><td>${b.s === 1 ? "Solo" : b.s}</td><td class="r n">${esc(b.tm)}</td><td>${b.with.filter((w) => w.toLowerCase() !== p.name.toLowerCase()).map(who).join(", ")}</td><td class="nw">${day.format(b.t)}</td><td>${b.url ? `<a class="proof" href="${esc(b.url)}" target="_blank" rel="noopener">Screenshot ${out}</a>` : '<span class="faint">picture expired</span>'}</td></tr>`).join("")}</tbody></table></div>` : `<p class="note">${esc(p.name)} has no approved PBs yet.</p>`;
}

/* ---------- The rest ---------- */
const SOON = { diary: ["Diary", "One card per boss with every tier ticked off, times per tier, and the diary leaderboard."], leaderboards: ["Leaderboards", "PB hiscores, monthly EHB, points, collection log, and messages sent between dates you choose."], clan: ["Clan", "Ranks, staff and roles, the drop log, the PB log, rank changes, audit log and checklist."], calendar: ["All events", "A calendar with coming events, every past event, and the hall of fame."] };
function soon(k) { const s = SOON[k] || SOON.clan; main.innerHTML = `<section class="soon wrap"><h1>${s[0]}</h1><p>${s[1]}</p><p class="faint">Not drawn yet. This mockup has the front page, events, an event page and the profile.</p><a class="btn" href="#home">Back to the front page</a></section>`; }

function showTip(html, e) { tip.innerHTML = html; tip.hidden = false; const r = tip.getBoundingClientRect(); tip.style.left = Math.max(8, Math.min(innerWidth - r.width - 8, e.clientX + 14)) + "px"; tip.style.top = Math.max(8, e.clientY - r.height - 12) + "px"; }
document.addEventListener("pointermove", (e) => { const t = e.target.closest?.("[data-tip]"); if (t) showTip(esc(t.dataset.tip), e); else if (!e.target.closest?.(".chart")) tip.hidden = true; });
document.addEventListener("focusin", (e) => { const t = e.target.closest("[data-tip]"); if (t) { const r = t.getBoundingClientRect(); showTip(esc(t.dataset.tip), { clientX: r.left, clientY: r.top }); } });

const nav = $("#nav"), burger = $(".burger"), sub = $(".sub"), subB = $("button", sub);
burger.onclick = () => burger.setAttribute("aria-expanded", nav.classList.toggle("open"));
subB.onclick = () => subB.setAttribute("aria-expanded", sub.classList.toggle("open"));
document.addEventListener("click", (e) => { if (!sub.contains(e.target)) { sub.classList.remove("open"); subB.setAttribute("aria-expanded", false); } if (!e.target.closest(".find")) list.hidden = true; });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") { sub.classList.remove("open"); subB.setAttribute("aria-expanded", false); list.hidden = true; tip.hidden = true; } });
const find = $("#find"), list = $(".find-list");
find.oninput = find.onfocus = () => { const q = find.value.toLowerCase(), h = Object.values(M.profiles).filter((p) => [p.name, p.rsn, ...p.alts].some((n) => n.toLowerCase().includes(q))); list.hidden = false; list.innerHTML = h.map((p) => `<a href="#player/${p.key}">${esc(p.name)}<span>${esc(p.rank)}</span></a>`).join("") || "<p>Only the four example profiles work in this mockup.</p>"; };

function route() {
  const [a, b, c] = decodeURIComponent(location.hash.slice(1) || "home").split("/"), same = route.last === a + (a === "player" ? b : "");
  tip.hidden = true; list.hidden = true; find.value = ""; nav.classList.remove("open"); burger.setAttribute("aria-expanded", false); sub.classList.remove("open"); subB.setAttribute("aria-expanded", false);
  if (a === "events") eventsPage(); else if (a === "event") eventPage(b); else if (a === "player") player(b, c); else if (a === "soon") soon(b); else home();
  $$("[data-nav]").forEach((n) => n.toggleAttribute("aria-current", n.dataset.nav === (a === "soon" ? b : a === "event" ? "events" : a)));
  if (!same) scrollTo(0, 0); route.last = a + (a === "player" ? b : "");
  dispatchEvent(new Event("page"));
}
addEventListener("hashchange", route);
$("#made").textContent = "Mockup with real data from " + day.format(M.made) + ".";
route();
