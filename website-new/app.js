"use strict";
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const main = $("#main"), tip = $("#tip");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const num = (n) => Math.round(n).toLocaleString("en-GB");
const dec = (n) => r1(n).toLocaleString("en-GB", { minimumFractionDigits: 1 });
const gp = (v) => v >= 1e9 ? (v / 1e9).toFixed(2).replace(/\.?0+$/, "") + "B" : v >= 1e7 ? Math.round(v / 1e6) + "M" : (v / 1e6).toFixed(1).replace(".0", "") + "M";
const F = (o) => new Intl.DateTimeFormat("en-GB", o);
const day = F({ day: "numeric", month: "short", year: "numeric" }), dayT = F({ day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }), wk = F({ weekday: "short", hour: "2-digit", minute: "2-digit" }), long = F({ weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }), month = F({ month: "long", timeZone: "UTC" }), monthY = F({ month: "long", year: "numeric", timeZone: "UTC" }), dayM = F({ day: "numeric", month: "short" }), monS = F({ month: "short" });
const date = (t) => t && !isNaN(t) ? day.format(t) : "";
const ago = (t) => { const h = (Date.now() - t) / 36e5; return h < 1 ? "just now" : h < 24 ? Math.floor(h) + " h ago" : h < 24 * 14 ? Math.floor(h / 24) + (h < 48 ? " day ago" : " days ago") : date(t); };
const cap1 = (s) => s && s[0].toUpperCase() + s.slice(1);
const plural = (n, w) => `${num(n)} ${w}${n === 1 ? "" : "s"}`;
const link = (n) => "#player/" + enc(nameOf(n));
// A name that is too long for its place gets smaller until it fits on one line
const fit = () => $$(".fit").forEach((e) => {
  const c = getComputedStyle(e), r = document.createRange(); r.selectNodeContents(e); e.style.fontSize = "";
  for (let i = 0; i < 5; i++) {
    const room = e.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight), w = r.getBoundingClientRect().width;
    if (w <= room + 1) break;
    e.style.fontSize = Math.floor(parseFloat(c.fontSize) * room / w) + "px";
  }
});
const who = (n) => userOf(n) ? `<a class="who" href="${link(n)}">${esc(nameOf(n))}</a>` : `<span class="who">${esc(n)}</span>`;
const names = (l) => l.length < 3 ? l.map(who).join(" and ") : l.slice(0, -1).map(who).join(", ") + " and " + who(l.at(-1));
const ico = (id, alt = "") => id ? `<img class="ico" src="https://static.runelite.net/cache/item/icon/${+id}.png" alt="${esc(alt)}" width="36" height="32" loading="lazy">` : `<span class="ico none" aria-hidden="true"></span>`;
const out = '<svg class="out" viewBox="0 0 10 10" width="9" aria-hidden="true"><path d="M3 1h6v6M9 1 1 9" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>';
const boss = (n, w, c = "boss") => `<img class="${c}" src="${art(n.replace(/ /g, "_") + ".png", w)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">`;
const bossM = (m, w, c = "") => BOSS_ART[m] ? boss(BOSS_ART[m], w, c) : ico(bossIcon(m));
const rankPic = (n) => `${LIVE}/icons/${enc(String(n).toLowerCase())}.webp`, rankIcon = (n) => `<img class="rk-i" src="${rankPic(n)}" alt="" onerror="this.remove()">`;
const tierIcon = (i) => i ? `<img class="tier" src="${LIVE}/icons/diary${TIERS[i - 1].toLowerCase()}.png" alt="" onerror="this.remove()">` : "";
const bingo = (page, id) => `${SITE}/bingo/${page}?event=${id}`;
const bingoLinks = (id, live) => `<div class="row bingo-l"><a class="btn${live ? "" : " ghost"}" href="${bingo("board", id)}">Bingo board</a><a class="btn ghost" href="${bingo("drops", id)}">Drop log</a><a class="btn ghost" href="${bingo("info", id)}">Point values</a></div>`;
// AQ is what the bot fills in for members who never chose a flag
const land = new Intl.DisplayNames("en", { type: "region" });
const nation = (u) => { const c = { UK: "GB" }[u?.nationality] || u?.nationality; return /^[A-Z]{2}$/.test(c || "") && c !== "AQ" ? c : ""; };
const flag = (u) => { const c = nation(u); return c ? `<img class="flag" src="https://flagcdn.com/w40/${c.toLowerCase()}.png" alt="${esc(land.of(c))}" data-tip="${esc(land.of(c))}" loading="lazy" onerror="this.remove()">` : ""; };
// The helmet of an ironman account, as in the game. RuneProfile says "Hardcore Ironman", WiseOldMan "hardcore"
const iron = (type) => {
  const t = String(type || "").toLowerCase().replace(/_/g, " "), k = t.replace(/ ?ironman$/, ""); if (!t || !/^(hardcore|ultimate|(hardcore |unranked )?group)?$/.test(k)) return "";
  const n = k ? cap(k) + " ironman" : "Ironman"; return `<img class="iron" src="https://oldschool.runescape.wiki/images/${n.replace(/ /g, "_")}_chat_badge.png" alt="${n}" data-tip="${n}" onerror="this.remove()">`;
};
const seg = (items, on, attr, label) => `<div class="seg small" role="group" aria-label="${label}">${items.map(([k, n]) => `<button data-${attr}="${esc(k)}" aria-pressed="${String(on) === String(k)}">${n}</button>`).join("")}</div>`;
const tabs = (items, on, base) => `<nav class="tabs" aria-label="Pages">${items.map(([k, n]) => `<a href="${base}/${k}" data-tab="${k}" ${k === on ? 'aria-current="page"' : ""}>${n}</a>`).join("")}</nav>`;
const head = (t, p = "") => `<section class="head wrap"><h1>${t}</h1>${p ? `<p>${p}</p>` : ""}</section>`;

// Shows "Loading", then the page part. If a source is down, the rest of the page still works.
// While it loads, the part keeps its height. Otherwise the page gets shorter, and the browser scrolls up.
function fill(el, data, draw, msg = "Loading") {
  if (!el) return;
  const id = el._n = (el._n || 0) + 1, on = () => el.isConnected && el._n === id;
  if (msg) { el.style.minHeight = el.offsetHeight + "px"; el.innerHTML = `<p class="load">${msg}</p>`; }
  return Promise.resolve(data).then((x) => { if (on()) { el.style.minHeight = ""; draw(x, el); dispatchEvent(new Event("page")); } }).catch((e) => {
    console.warn(e); if (!on() || !msg) return;
    el.style.minHeight = ""; el.innerHTML = '<p class="note">This could not be loaded right now. <button class="link" data-retry>Try again</button></p>';
    $("[data-retry]", el).onclick = () => { route.last = null; route(); };
  });
}
const BIG = "Loading all clan drops. The first time takes a few seconds";

/* ---------- Proof of a drop ---------- */
// A link when the picture still works, otherwise only the number of the drop
const shot = (u, id, text = "Screenshot") => picture(u) ? `<a class="proof" href="${esc(u)}" target="_blank" rel="noopener">${text} ${out}</a>` : id ? `<span class="proof faint" title="Drop number">#${+id}</span>` : "";
const proof = (d) => shot(d.img, d.id) + (d.st === "SUBMITTED" ? '<span class="wait">Waiting for review</span>' : "");
const pointProof = (p) => { const { pb, drop } = sourceOf(p); return pb ? shot(pb.img) : drop ? shot(drop.img, drop.id) : ""; };
// The points log shows at once. Which drop or PB the points were for is filled in afterwards.
const NEED = {};
const upgrade = () => { if ($("[data-pt]")) loadSources().then(() => $$("[data-pt]").forEach((e) => { e.outerHTML = pointProof(NEED[e.dataset.pt]); })).catch(() => {}); };

/* ---------- Tables with search, sorting and "Show more" ---------- */
function grid(el, { rows: all, cols, find, tools = "", per = 25, sort = null, tie = null, cls = "", unit = "row" }) {
  const st = { q: "", n: per, s: sort, d: -1 };
  el.innerHTML = `<div class="tools">${find ? '<input class="in" type="search" placeholder="Search" aria-label="Search">' : ""}${tools}<span class="faint"></span></div><div class="scroll"><table class="${cls}"><thead></thead><tbody></tbody></table></div><button class="more" hidden>Show more</button>`;
  const draw = () => {
    let l = all; const q = st.q.toLowerCase().trim();
    if (q) l = l.filter((r) => find(r).toLowerCase().includes(q));
    if (st.s != null) { const f = cols[st.s].s; l = [...l].sort((a, b) => { const x = f(a), y = f(b); return (typeof x === "string" ? -x.localeCompare(y) : x - y) * st.d || (tie ? tie(a, b) : 0); }); }
    $("thead", el).innerHTML = `<tr>${cols.map((c, i) => `<th class="${c.c || ""}">${c.s ? `<button data-c="${i}" ${st.s === i ? 'aria-pressed="true"' : ""}>${c.h}</button>` : c.h}</th>`).join("")}</tr>`;
    $("tbody", el).innerHTML = l.slice(0, st.n).map((r, i) => `<tr>${cols.map((c) => `<td class="${c.c || ""}">${c.v(r, i)}</td>`).join("")}</tr>`).join("") || `<tr><td colspan="${cols.length}" class="mu">Nothing found.</td></tr>`;
    $(".tools .faint", el).textContent = plural(l.length, unit); $(".more", el).hidden = l.length <= st.n; upgrade(); if ($("[data-ava]", el)) avatars(); // every redraw makes new, empty icons
  };
  el.oninput = (e) => { if (e.target.type === "search") { st.q = e.target.value; st.n = per; draw(); } };
  $("thead", el).onclick = (e) => { const b = e.target.closest("[data-c]"); if (!b) return; const i = +b.dataset.c; st.d = st.s === i ? -st.d : -1; st.s = i; st.n = per; draw(); };
  $(".more", el).onclick = () => { st.n += per * 2; draw(); };
  draw();
}
const barList = (l, fmt = num, extra) => { const mx = l[0]?.v || 1; return `<ol class="rank">${l.map((r) => `<li><div><span>${who(r.name)}${extra ? extra(r) : ""}</span><b>${fmt(r.v)}</b></div><div class="track"><i style="width:${r.v / mx * 100}%"></i></div></li>`).join("")}</ol>`; };

/* ---------- Events: bar, last event, earlier events ---------- */
// Boss per event. It is only decoration, picked by hand.
const EVENT_BOSS = { 7: "Vorkath", 6: "Yama", 5: "Sol Heredit" };
const WON_BOSS = { 25: "Sol Heredit", 24: "Duke Sucellus", 22: "The Hueycoatl", 20: "Amoxliatl", 19: "Araxxor", 18: "TzKal-Zuk", 17: "Alchemical Hydra (serpentine)", 16: "Verzik Vitur", 15: "Ice demon", 14: "The Leviathan", 13: "Zulrah (serpentine)", 12: "Corporeal Beast", 11: "Tumeken's Warden", 10: "Nex", 9: "The Nightmare", 8: "Corporeal Beast (Christmas)", 7: "Corrupted Hunllef", 6: "TzTok-Jad", 5: "Great Olm", 4: "Vorkath", 3: "General Graardor", 2: "Kree'arra", 1: "Commander Zilyana" };
const SPARE = ["Vorkath", "Araxxor", "Cerberus", "Nex", "The Leviathan", "Vardorvis"];
const COUNT = `<div class="count" role="timer" aria-label="Time left">${["days", "hours", "min", "sec"].map((u) => `<div><b data-u="${u}">0</b><span>${u}</span></div>`).join("")}</div>`;
function countdown(to) {
  const tick = () => {
    if (!$("[data-u]")) return clearInterval(iv);
    const s = Math.max(0, Math.floor((to - Date.now()) / 1000)), v = { days: Math.floor(s / 86400), hours: Math.floor(s / 3600) % 24, min: Math.floor(s / 60) % 60, sec: s % 60 };
    for (const k in v) $$(`[data-u=${k}]`).forEach((e) => { e.textContent = k === "days" ? v[k] : String(v[k]).padStart(2, "0"); });
  };
  const iv = setInterval(tick, 1000); tick();
}
// Only when an admin has written rules for this bingo in the Builder
const rulesLink = (row, id) => api("/bingo/rules?event_id=" + id).then((r) => { if (r.rules) row?.insertAdjacentHTML("beforeend", `<a class="btn ghost rules" href="${bingo("rules", id)}">Rules</a>`); }).catch(() => {});
function nextBar(el) {
  return fill(el, eventList(), (l) => {
    const now = Date.now(), live = l.find((e) => e.start <= now && e.end > now), e = live || l.filter((x) => x.start > now).at(-1);
    if (!e) return el.remove();
    el.innerHTML = `<section class="next ${live ? "live-now" : ""}"><div class="wrap next-in">${boss(EVENT_BOSS[e.id] || SPARE[e.id % 6], 160, "")}<div><p>${live ? "Live now, ends in" : "Next event"}</p><h2>${esc(e.name)}</h2><p>${long.format(live ? e.end : e.start)}</p></div>${COUNT}<div class="row"><a class="btn" href="${bingo(live ? "board" : "", e.id)}">${live ? "Bingo board" : "Bingo page"}</a><a class="btn ghost" href="#event/${e.id}">${live ? "Event page" : "Details"}</a></div></div></section>`;
    countdown(live ? e.end : e.start); rulesLink($(".row", el), e.id);
  }, "");
}
const TC = {}; // team colour by id, so a team keeps its colour everywhere
const colours = (E) => [...E.teams].sort((a, b) => a.id - b.id).forEach((t, i) => { TC[t.id] = `var(--t${i % 6 + 1})`; });
const dot = (id) => `<i class="dot" style="background:${TC[id] || "var(--fa)"}"></i>`;
const nPlayers = (E) => E.players.filter((p) => p.in).length;
const lastEvent = () => eventList().then((l) => { const e = l.find((x) => x.end < Date.now()); return e ? eventData(e.id) : null; });
function podium(E) {
  const T = E.teams.slice(0, 3), o = [T[1], T[0], T[2]].filter(Boolean), mx = T[0].pts || 1;
  return `<ol class="podium">${o.map((t) => { const i = T.indexOf(t); return `<li style="--c:${TC[t.id]};--h:${Math.max(0.3, t.pts / mx)}"><div class="pod-n"><b>${esc(t.name)}</b><span>${t.done} of ${E.tiles.length} tiles</span></div><div class="pod-b"><strong>${num(t.pts)}</strong><span>${["1st", "2nd", "3rd"][i]}</span></div></li>`; }).join("")}</ol>`;
}
const lastPoster = (el, tag) => fill(el, lastEvent(), (E) => {
  if (!E) return el.remove();
  colours(E); const [back, front] = scene("night", 5), f = E.fun, tn = Object.fromEntries(E.teams.map((t) => [t.id, t.name]));
  el.innerHTML = `<section class="poster last">${back}${boss(EVENT_BOSS[E.id] || SPARE[E.id % 6], 900)}${front}
    <div class="wrap last-in"><div class="last-t"><p class="lead">Last event</p><${tag} class="huge">${esc(E.name)}</${tag}>
      <p class="when">${nPlayers(E)} players, ${E.drops.length} drops and ${num(E.totH)} hours of bossing in one weekend</p><div class="row"><a class="btn" href="#event/${E.id}">Replay the event</a><a class="btn ghost" href="${bingo("board", E.id)}">Bingo board</a><a class="btn ghost" href="#event/${E.id}/fun">Fun stats</a></div></div>${podium(E)}</div></section>
  <section class="strip"><div class="wrap"><ul class="facts">
    ${f.val ? `<li>${ico(f.val.icon)}<div><span>Most valuable drop, ${gp(f.val.v * 1e6)}</span><b>${esc(f.val.item)}</b>${names(f.val.who)}</div></li>` : ""}
    ${f.grind ? `<li>${ico(bossIcon(f.grind.m))}<div><span>Longest grind, ${dec(f.grind.h)} hours</span><b>${num(f.grind.kc)} ${esc(bossName(f.grind.m))}</b>${who(f.grind.who)}</div></li>` : ""}
    ${f.last ? `<li>${ico(E.tiles[f.last.i].ic)}<div><span>Last tile, ${dec((E.end - f.last.t) / 36e5)} hours before the end</span><b>${esc(E.tiles[f.last.i].n)}</b>${esc(tn[f.last.team])}</div></li>` : ""}</ul></div></section>`;
});
const past = (w) => {
  const row = `<span class="p-art">${boss(w.team ? WON_BOSS[w.id] || SPARE[w.id % 6] : EVENT_BOSS[w.ev] || SPARE[w.ev % 6], 200, "")}</span><div><b>${esc(w.n)}</b><span>${esc(w.d)}</span></div>`;
  return `<li>${w.team ? `<details><summary>${row}<div class="p-win"><span>Winner</span><b>${esc(w.team)}</b></div><span class="open">Show team</span></summary><p>${w.who.map(who).join(", ")}</p></details>` : `<div class="sum">${row}</div>`}
    ${w.ev ? `<nav class="p-go" aria-label="${esc(w.n + " " + w.d)}"><a href="#event/${w.ev}">Replay the event</a><a href="#event/${w.ev}/fun">Fun stats</a><a href="${bingo("board", w.ev)}">Bingo board</a></nav>` : ""}</li>`;
};
// The winners, with a link to the event page for every bingo that has one. The two lists have no
// number in common, so they are matched by the name of the winning team and the year. A bingo that
// is not in the list of winners gets a row of its own, unless it is the last event: that is above.
async function earlierEvents() {
  const [won, evs] = await Promise.all([winners(), eventList().catch(() => [])]), done = evs.filter((e) => e.end < Date.now()), l = [...won];
  const teams = await Promise.all(done.map((e) => api("/bingo/teams?event_id=" + e.id, 60).then((t) => t.map((x) => normName(x.name))).catch(() => [])));
  let at = 0;
  done.forEach((e, i) => {
    const w = won.find((x) => !x.ev && teams[i].includes(normName(x.team)) && x.d.includes(new Date(e.start).getUTCFullYear()));
    if (w) { w.ev = e.id; at = l.indexOf(w) + 1; } else if (i) l.splice(at++, 0, { n: e.name.replace(/ \d{4}$/, ""), d: monthY.format(e.start), ev: e.id });
  });
  return { l, won: won.length };
}

/* ---------- Front page ---------- */
const lastCard = (el) => fill(el, lastEvent(), (E) => {
  if (!E) return el.remove();
  colours(E); const [back, front] = scene("night", 5, 900, 400);
  el.innerHTML = `<section class="le">${back}${boss(EVENT_BOSS[E.id] || SPARE[E.id % 6], 600)}${front}<div class="le-in"><p class="lead">Last event</p><h2>${esc(E.name)}</h2><p>${nPlayers(E)} players, ${E.drops.length} drops, ${num(E.totH)} hours of bossing</p>
    <ol>${E.teams.slice(0, 3).map((t, i) => `<li class="p${i + 1}"><b class="pl">${i + 1}</b><span>${esc(t.name)}</span><b>${num(t.pts)}</b></li>`).join("")}</ol><div class="row"><a class="btn" href="#event/${E.id}">Open the event</a><a class="btn ghost" href="${bingo("board", E.id)}">Bingo board</a><a class="btn ghost fun-l" href="#event/${E.id}/fun">Fun stats</a></div></div></section>`;
});
const momCard = (el) => fill(el, api("/miscroles"), (l) => {
  const x = l.find((r) => r.roleName === "motm"), u = x && userOf(x.displayName); if (!x) return el.remove();
  el.innerHTML = `<section class="mom"><p>Member of the month</p>${ava(x.displayName)}<h2 class="fit">${who(x.displayName)}${flag(u)}</h2>${u ? `<p class="mom-r">${rankIcon(u.rank_name)}${esc(cap(u.rank_name))}, ${num(+u.points || 0)} points</p>` : ""}</section>`; avatars();
});
const ACT = {
  drop: (a) => [`received <b>${esc(a.what)}</b>`, gp(a.v)],
  pet: (a) => [`got the pet <b>${esc(a.what)}</b>`, ""],
  pb: (a) => [`set a PB at <b>${esc(a.what)}</b>`, `${a.time}, ${size(a.size)}`],
  mile: (a) => [a.m === "kc" ? `reached <b>${num(a.n)} kills</b> at ${esc(a.what)}` : a.m === "xp" ? `reached <b>${a.n / 1e6}M XP</b> in ${esc(a.what)}` : `filled <b>${num(a.n)} slots</b> of the collection log`, ""],
  rank: (a) => [`ranked up to <b>${esc(a.what)}</b>`, ""],
};
const AF = { all: ["All", () => 1], drop: ["Drops", (a) => a.k === "drop" || a.k === "pet"], pb: ["PBs", (a) => a.k === "pb"], mile: ["Milestones", (a) => a.k === "mile" || a.k === "rank"] };
const wikiIco = (f) => `<img class="ico" src="https://oldschool.runescape.wiki/images/${f}" alt="" width="44" height="44" loading="lazy" referrerpolicy="no-referrer">`;
const actIco = (a) => a.k === "rank" ? `<span class="ico up">${rankIcon(a.rank)}</span>` : a.icon ? ico(a.icon) : a.m === "xp" ? wikiIco(a.what.replace(/ /g, "_") + "_icon.png") : a.m === "log" ? wikiIco("Collection_log.png") : ico(null);
function activity(el) {
  fill(el, activityList(), (all) => {
    const st = { f: "all", n: 7 };
    const draw = () => {
      const L = all.filter(AF[st.f][1]), S = L.slice(0, st.n);
      el.innerHTML = `<div class="sec-h"><h2>Recent activity</h2>${seg(Object.entries(AF).map(([k, [n]]) => [k, n]), st.f, "af", "Show")}</div>
        <ul class="act">${S.map((a) => { const [t, x] = ACT[a.k](a); return `<li class="${a.k}">${actIco(a)}<p>${names(a.who)} ${t}<span>${[x, ago(a.t)].filter(Boolean).join(", ")}</span></p>${a.d ? proof(a.d) : shot(a.url)}</li>`; }).join("") || "<li><p>Nothing in the last two weeks.</p></li>"}</ul>
        ${L.length > S.length ? '<button class="more" data-more>Show more</button>' : ""}`;
    };
    el.onclick = (e) => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.af) { st.f = b.dataset.af; st.n = 7; } else st.n += 10; draw(); };
    draw();
  });
}
// In the first week of a month the finished month is shown
const bestMonth = () => { const d = new Date(); if (d.getUTCDate() < 8) d.setUTCDate(0); return [d.getUTCFullYear(), d.getUTCMonth(), new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1))]; };
const ava = (n) => `<span class="ava" data-i="${esc([...String(n)][0]?.toUpperCase() || "?")}" data-ava="${esc(n)}"></span>`;
const avatars = () => api("/discordProfileUrl", 60).then((l) => { const m = Object.fromEntries(l.map((x) => [x.displayName, x.discordProfileImageUrl])); $$("[data-ava]").forEach((e) => { const u = m[nameOf(e.dataset.ava)]; e.removeAttribute("data-ava"); if (u) e.innerHTML = `<img src="${esc(u.replace(/([?&]size=)\d+/, "$1128"))}" alt="" loading="lazy" onerror="this.remove()">`; }); }).catch(() => {});
// The picture shows when the parade can't: no answer, no saved characters, or a browser without 3D
const PHOTO = `<section class="photo"><img src="${LIVE}/icons/homepage.png" alt="Sanity members together in the game" loading="lazy"></section>`;
const PARADE = `<section class="parade" data-parade><div class="par-v"><a class="par-n" hidden></a></div>
  <div class="wrap par-t" hidden><div class="seg small par-p" role="group" aria-label="Background"></div><button class="par-s" hidden></button></div></section>`;
// Wrapped, until the end of January. A browser that still has the old index.html doesn't load wrapped.js yet
const hasWrapped = typeof wrapped === "function";
const wrapBar = () => hasWrapped && Date.now() < Date.UTC(WRAP_YEAR + 1, 1, 1) ? `<section class="wr-bar"><div class="wrap"><div><h2>Sanity Wrapped ${WRAP_YEAR}</h2><p>Your year in the clan: bosses, drops, PBs, events and hours in voice.</p></div><a class="btn" href="#wrapped">Open Wrapped</a></div></section>` : "";
function home() {
  const [y, m, d] = bestMonth(), mn = month.format(d), rank = gained("ehb", y, m);
  main.innerHTML = `<h1 class="vh">Sanity</h1><div id="next"></div>${wrapBar()}
  <div class="wrap duo"><div id="last"></div><div id="motm"></div></div>
  <section class="band"><div class="wrap cols"><section id="act"></section>
    <aside><div class="sec-h"><h2>Most EHB in ${mn}</h2><a href="#leaderboards/ehb">All</a></div><div id="ehb"></div></aside></div></section>
  <div id="potm"></div>
  ${PARADE}`;
  nextBar($("#next")); lastCard($("#last")); momCard($("#motm")); activity($("#act"));
  fill($("#ehb"), rank, (l, el) => { el.innerHTML = l.length ? barList(l.slice(0, 5), dec) : '<p class="note">Nothing yet this month.</p>'; });
  fill($("#potm"), playerOfMonth(y, m), ({ voice, list: [p] }, el) => {
    if (!p) return el.remove();
    const [gb, gf] = scene("dawn", 3, 1600, 560, 0.2);
    el.innerHTML = `<section class="potm">${gb}${gf}<div class="wrap potm-in"><div class="potm-txt"><p class="lead how">Player of the month <button aria-label="How is this counted?" aria-describedby="potm-how">?</button><span class="rp-box" id="potm-how" role="tooltip"><b>Up to 100 points, half Discord and half in the game</b><span>${voice ? "Messages 25, time in voice with others 25" : "Messages 50"}, drops and diaries 35, EHB 15.</span><span>A drop or diary with clan members counts four times as much as a solo one, and at least one is needed.</span><span>Every part is compared with the best member of the month.</span></span></p><h2 class="huge fit">${who(p.name)}</h2><p class="big">${num(Math.round(p.score))}<span>of 100 points in ${mn}</span></p><div id="facts"></div></div>
      <div class="model" data-model="${esc((userOf(p.name)?.rsns || [p.name]).join("|"))}"><p class="model-note">Loading character</p><button class="model-pause" hidden></button></div>
      <ul class="mini">${[["messages", p.messages, "messages"], voice && ["voiceHours", Math.round(p.voiceHours), "hours in voice with others"], ["dropPoints", p.clanDrops, "drops and diaries with clan members"], ["ehb", Math.round(p.ehb), "EHB"]].filter(Boolean).map(([k, v, t]) => `<li><b>${num(v)}</b><span>${t}</span><span class="track thin"><i style="width:${p.share[k] * 100}%"></i></span></li>`).join("")}</ul></div></section>`;
    facts($("#facts"), p, y, m);
  });
}
// The best drop, and two other facts that differ every visit. The button shows the next two
function facts(el, p, y, m) {
  fill(el, Promise.all([monthDrops(p.name, y, m).catch(() => []), gainedBosses(userOf(p.name)?.rsns || [p.name], y, m).catch(() => [])]), ([D, B]) => {
    const [best, rest] = [[], []]; for (const f of potmFacts(p, D, B, y, m)) (f.t === "Best drop" ? best : rest).push(f);
    for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
    if (!best.length && !rest.length) return el.remove();
    const draw = () => { el.innerHTML = `<ul class="facts-l">${[...best, ...rest.slice(0, 2)].map((f) => `<li>${f.icon ? ico(f.icon) : ""}<div><span>${f.t}</span><b>${f.who ? who(f.who) + ", " : ""}${esc(f.x)}${f.v ? ", " + gp(f.v) : ""}</b></div></li>`).join("")}</ul>${rest.length > 2 ? '<button class="link">Show other facts</button>' : ""}`; const b = $("button", el); if (b) b.onclick = () => { rest.push(...rest.splice(0, 2)); draw(); $("button", el).focus(); }; };
    draw();
  }, "");
}
function eventsPage() {
  main.innerHTML = `<div id="next"></div><div id="last"></div><section class="band"><div class="wrap"><div class="sec-h"><h2>Earlier events</h2><span class="faint" id="n"></span></div><div id="past"></div></div></section>`;
  nextBar($("#next")); lastPoster($("#last"), "h1");
  fill($("#past"), earlierEvents(), ({ l, won }, el) => {
    $("#n").textContent = `${won} winners since June 2020`;
    const show = (n) => { el.innerHTML = `<ul class="past">${l.slice(0, n).map(past).join("")}</ul>${n < l.length ? `<button class="more">Show all ${l.length}</button>` : ""}`; if (n < l.length) $(".more", el).onclick = () => show(l.length); };
    show(5);
  });
}

/* ---------- Event page ---------- */
// To another event, on the same tab
const evPick = (l, id) => l.length < 2 ? "" : `<label class="ev-pick"><span>Switch event</span><select>${l.map((e) => `<option value="${e.id}" ${e.id === id ? "selected" : ""}>${esc(e.name)}</option>`).join("")}</select></label>`;
const evPicked = () => { const s = $(".ev-pick select"); if (s) s.onchange = () => { const t = location.hash.split("/")[2]; location.hash = "event/" + s.value + (t ? "/" + t : ""); }; };
let E = null, team = {};
const ev = { t: 0, sel: "all", tile: null, play: false, speed: 1, luck: 0, sort: "pts" };
const EV_TABS = [["board", "Board"], ["teams", "Teams"], ["ehb", "EHB"], ["mvp", "MVP"], ["luck", "Luck"], ["fun", "Fun stats"]];
const EV_DRAW = { board: tBoard, teams: tTeams, ehb: tEhb, mvp: tMvp, luck: tLuck, fun: tFun };
async function eventPage(id, tab = "board") {
  id = +id || (await lastEvent())?.id;
  if (main.dataset.on === "event" + id && $("#tab")) { ev.play = false; $$(".tabs a").forEach((a) => a.toggleAttribute("aria-current", a.dataset.tab === tab)); return (EV_DRAW[tab] || tBoard)(freshTab()); }
  main.dataset.on = "event" + id;
  main.innerHTML = '<div class="wrap body"><p class="load">Loading the event</p></div>';
  fill(main, eventList().then(async (l) => { const e = l.find((x) => x.id === id); return { l, e, x: e && e.start < Date.now() ? await eventData(id) : null }; }), ({ l, e, x }) => {
    if (!e) { main.innerHTML = head("Event not found", "It may have been a test event.") + '<div class="wrap body"><a class="btn" href="#events">All events</a></div>'; return; }
    const [back, front] = scene("night", id + 2), top = (inner) => `<section class="poster page">${back}${boss(EVENT_BOSS[id] || SPARE[id % 6], 900)}${front}<div class="wrap poster-in"><h1 class="huge">${esc(e.name)}</h1><p class="when">${long.format(x?.start || e.start)} until ${long.format(x?.end || e.end)}, your time</p>${inner}<div class="ev-go">${bingoLinks(id, e.end > Date.now())}${evPick(l, id)}</div></div></section>`;
    if (!x) { main.innerHTML = top(COUNT) + '<div class="wrap body"><p class="note">The board and the teams appear here when the event starts.</p></div>'; evPicked(); rulesLink($(".bingo-l"), id); return countdown(e.start); }
    E = x; team = Object.fromEntries(E.teams.map((t) => [t.id, t])); colours(E);
    Object.assign(ev, { t: E.end, sel: "all", tile: null, play: false, luck: E.teams[0]?.id });
    main.innerHTML = top(`<dl class="figs"><div><dt>Players</dt><dd>${nPlayers(E)}</dd></div><div><dt>Drops</dt><dd>${E.drops.length}</dd></div><div><dt>Kills</dt><dd>${num(E.totKc)}</dd></div><div><dt>Hours bossed</dt><dd>${num(E.totH)}</dd></div></dl>`)
      + `<div class="wrap body">${E.levels ? `<p class="note">This is a Levels board. The <a href="${bingo("board", id)}">bingo board</a> shows which levels are open.</p>` : ""}${tabs(EV_TABS, tab, "#event/" + id)}<div id="tab"></div></div>`;
    evPicked(); rulesLink($(".bingo-l"), id);
    (EV_DRAW[tab] || tBoard)($("#tab"));
  }, "");
}
const freshTab = () => { const n = document.createElement("div"); n.id = "tab"; $("#tab").replaceWith(n); return n; };
function stateAt(t) {
  const st = {};
  for (const tm of E.teams) st[tm.id] = { raw: Array(E.tiles.length).fill(0), pts: 0, done: 0 };
  for (const d of E.drops) { if (d.t > t) break; const s = st[d.team]; if (s) for (const i of d.tiles) s.raw[i] += E.tiles[i].type === "Points" ? d.ip : 1; }
  for (const tm of E.teams) E.tiles.forEach((x, i) => { if (x.type !== "KC" && st[tm.id].raw[i] >= x.need) { st[tm.id].pts += x.pts; st[tm.id].done++; } });
  return st;
}
const tileImg = (x) => x.img || (x.m && BOSS_ART[x.m] ? art(BOSS_ART[x.m].replace(/ /g, "_") + ".png", 280) : null);
function tBoard(el) {
  const W = E.end - E.start, N = E.teams.length, LH = 36 / N;
  el.innerHTML = `
  <div class="board-l">
    <div>
      <div class="seg" role="group" aria-label="Team shown on the board"><button data-sel="all">All teams</button>${E.teams.map((t) => `<button data-sel="${t.id}">${dot(t.id)}${esc(t.name)}</button>`).join("")}</div>
      <div class="board" style="grid-template-columns:repeat(${E.cols},minmax(0,1fr))">${E.tiles.map((x, i) => { const im = tileImg(x); return `<button class="tile" data-i="${i}" aria-label="${esc(x.n)}, ${x.pts} points">
        <span class="t-img">${im ? `<img src="${esc(im)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.outerHTML=this.dataset.f" data-f="${esc(ico(x.ic))}">` : ico(x.ic)}</span>
        <span class="t-n">${esc(x.n)}</span><span class="t-p">${x.pts}</span>
        <span class="t-b">${x.type === "KC" ? "<em>KC tile</em>" : E.teams.map((t) => `<i data-b="${t.id}"><s style="background:${TC[t.id]}"></s></i>`).join("")}</span></button>`; }).join("")}</div>
    </div>
    <aside class="board-s"><ol class="live"></ol><div class="tile-d"></div></aside>
  </div>
  <div class="tl">
    <button class="btn tl-play">Play the event</button>
    <div class="tl-mid">
      <div class="tl-now"><b></b><span></span></div>
      <div class="tl-bar"><svg viewBox="0 0 1000 36" preserveAspectRatio="none" aria-hidden="true">${E.teams.map((t, k) => `<line x1="0" x2="1000" y1="${(k + 0.5) * LH}" y2="${(k + 0.5) * LH}" class="lane"/>`).join("")}${E.compl.map((c) => `<rect x="${(c.t - E.start) / W * 1000 - 2}" y="${E.teams.findIndex((t) => t.id === c.team) * LH + 1}" width="4" height="${LH - 2}" style="fill:${TC[c.team]}"/>`).join("")}</svg><i class="tl-cur"></i>
      <input type="range" min="0" max="1000" step="1" aria-label="Moment in the event"></div>
      <p class="faint">Each mark is a finished tile, one row per team.</p>
    </div>
    ${seg([1, 2, 4].map((s) => [s, s + "x"]), ev.speed, "sp", "Speed")}
  </div>`;
  const range = $("input[type=range]", el);
  for (const i of new Set(E.drops.map((d) => d.icon))) if (i) new Image().src = `https://static.runelite.net/cache/item/icon/${i}.png`;
  let prev = null, shownKey = "", last = 0;
  const paint = () => {
    const st = stateAt(ev.t), ord = [...E.teams].sort((a, b) => st[b.id].pts - st[a.id].pts);
    $$(".tile", el).forEach((b) => {
      const i = +b.dataset.i, x = E.tiles[i]; b.setAttribute("aria-pressed", ev.tile === i);
      if (x.type === "KC") return;
      const shown = ev.sel === "all" ? E.teams : [team[ev.sel]];
      $$("[data-b]", b).forEach((bar) => { const id = +bar.dataset.b, on = shown.some((t) => t.id === id); bar.hidden = !on; const r = Math.min(1, st[id].raw[i] / x.need); bar.firstChild.style.width = r * 100 + "%"; bar.classList.toggle("full", r >= 1); });
      const full = shown.filter((t) => st[t.id].raw[i] >= x.need);
      b.classList.toggle("done", ev.sel !== "all" && full.length > 0); b.classList.toggle("lit", full.length > 0);
      b.style.setProperty("--c", ev.sel === "all" ? "var(--line2)" : TC[ev.sel]);
      if (prev && ev.play) for (const t of full) if (prev[t.id].raw[i] < x.need) b.animate([{ boxShadow: `0 0 0 3px ${getComputedStyle(document.documentElement).getPropertyValue(TC[t.id].slice(4, -1))}` }, { boxShadow: "0 0 0 0 transparent" }], { duration: 700 });
    });
    $(".live", el).innerHTML = ord.map((t, i) => `<li><span class="pl">${i + 1}</span><div><b>${dot(t.id)}${esc(t.name)}</b><span class="faint">${st[t.id].done} of ${E.tiles.length} tiles</span></div><span class="pts">${num(st[t.id].pts)}</span></li>`).join("");
    const f = (ev.t - E.start) / W; $(".tl-cur", el).style.left = f * 100 + "%"; range.value = f * 1000;
    $(".tl-now b", el).textContent = ev.t >= E.end ? "End of the event" : wk.format(ev.t);
    $(".tl-now span", el).textContent = ev.t >= E.end ? "" : dec((ev.t - E.start) / 36e5) + " hours in";
    $(".tl-play", el).textContent = ev.play ? "Pause" : ev.t >= E.end ? "Play the event" : "Continue";
    detail(); prev = st;
  };
  const row = (x, sub) => `<li>${ico(x.icon)}<div><b>${esc(x.item)}</b><span>${sub}</span></div>${shot(x.url, x.id, "#" + x.id)}</li>`;
  const detail = () => {
    const d = $(".tile-d", el);
    if (ev.tile == null) {
      const L = E.drops.filter((x) => x.t <= ev.t).slice(-6).reverse(), k = "f" + L.map((x) => x.id); if (k === shownKey) return; shownKey = k;
      d.innerHTML = `<h3>${ev.t >= E.end ? "Last drops" : "Drops just now"}</h3><ul class="feed">${L.map((x) => row(x, dot(x.team) + x.who.map(who).join(", "))).join("") || "<li>No drops yet.</li>"}</ul>`;
      return;
    }
    const x = E.tiles[ev.tile], L = E.drops.filter((q) => q.t <= ev.t && q.tiles.includes(ev.tile)), k = "t" + ev.tile + "." + L.length; if (k === shownKey) return; shownKey = k;
    d.innerHTML = `<div class="tile-h"><h3>${esc(x.n)}</h3><button class="link" data-close>Close</button></div><p class="faint">${esc(x.d)}, ${x.pts} points</p>` + (x.type === "KC" ? "<p>This tile counts kills. The current site does not add kill tiles to the score, so it stays empty here too.</p>" : E.teams.map((t) => { const l = L.filter((q) => q.team === t.id), r = sum(l, (q) => x.type === "Points" ? q.ip : 1); return `<div class="td-t"><b>${dot(t.id)}${esc(t.name)}<span>${Math.min(r, x.need)} of ${x.need}${x.type === "Points" ? " points" : ""}</span></b><ul class="feed">${l.map((q) => row(q, `${q.who.map(who).join(", ")}, ${wk.format(q.t)}`)).join("") || '<li class="faint">Nothing yet</li>'}</ul></div>`; }).join(""));
  };
  const marks = () => { $$("[data-sel]", el).forEach((b) => b.setAttribute("aria-pressed", String(ev.sel) === b.dataset.sel)); $$("[data-sp]", el).forEach((b) => b.setAttribute("aria-pressed", ev.speed === +b.dataset.sp)); };
  const step = (now) => { // the whole event in about 25 seconds at normal speed
    if (!ev.play || !el.isConnected) { ev.play = false; return; }
    if (last && now - last < 45) return requestAnimationFrame(step);
    if (last) ev.t = Math.min(E.end, ev.t + (now - last) / 25000 * W * ev.speed);
    last = now; if (ev.t >= E.end) ev.play = false; paint(); if (ev.play) requestAnimationFrame(step);
  };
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
  marks(); paint();
}
function tTeams(el) {
  el.innerHTML = `<ul class="teams">${E.teams.map((t, i) => `<li><h3>${dot(t.id)}${esc(t.name)}</h3><span class="mu">Place ${i + 1}, ${num(t.pts)} points, ${dec(t.ehb)} hours</span><p>${t.cap ? `Captain ${who(t.cap)}${t.co ? `, with ${who(t.co)}` : ""}` : ""}</p><p>${E.players.filter((p) => p.team === t.id && p.in).map((p) => who(p.name)).join(", ")}</p></li>`).join("")}</ul>`;
}
const bossTips = (l) => l.slice(0, 3).map((b) => `<span data-tip="${esc(bossName(b.m))}: ${num(b.kc)} KC, ${dec(b.h)} hours">${ico(bossIcon(b.m), bossName(b.m))}</span>`).join("");
function tEhb(el) {
  const P = [...E.players].filter((p) => p.ehb).sort((a, b) => b.ehb - a.ehb), mx = P[0]?.ehb || 1;
  el.innerHTML = `${E.over ? `<section class="panel"><div class="sec-h"><h2>Hours bossed per team</h2><span class="legend">${E.teams.map((t) => `<span>${dot(t.id)}${esc(t.name)}</span>`).join("")}</span></div><div class="chart" id="ch"></div></section>` : `<section class="panel"><div class="sec-h"><h2>Hours bossed per team</h2><span class="faint">Only the final kill counts of this event were saved</span></div><ol class="bars">${[...E.teams].sort((a, b) => b.ehb - a.ehb).map((t) => `<li><span class="b-n">${dot(t.id)}${esc(t.name)}</span><span class="track"><i style="width:${t.ehb / Math.max(...E.teams.map((x) => x.ehb)) * 100}%;background:${TC[t.id]}"></i></span><b>${dec(t.ehb)}</b></li>`).join("")}</ol></section>`}
  <section><div class="sec-h"><h2>Hours per player</h2><span class="faint">Main and alts added together</span></div><ol class="bars">${P.slice(0, 25).map((p) => `<li><span class="b-n">${dot(p.team)}${who(p.name)}</span><span class="track"><i style="width:${p.ehb / mx * 100}%;background:${TC[p.team]}"></i></span><b>${dec(p.ehb)}</b><span class="b-i">${bossTips(p.top)}</span></li>`).join("")}</ol></section>`;
  const box = $("#ch"); if (!box) return;
  const most = Math.max(...E.teams.map((t) => t.ehb), 10), gap = [5, 10, 20, 25, 50, 100, 200, 500].find((g) => most / g <= 5) || 1000, max = Math.ceil(most / gap) * gap;
  const draw = () => {
    if (!box.isConnected) return ro.disconnect();
    const w = box.clientWidth, h = 300, narrow = w < 560, L = 38, R = narrow ? 12 : 140, T = 12, Bm = 28, n = E.ts.length - 1;
    const x = (i) => L + (w - L - R) * i / n, y = (v) => T + (h - T - Bm) * (1 - v / max);
    const tk = [], d0 = new Date(E.start); d0.setMinutes(0, 0, 0); for (let t = +d0; t <= E.end; t += 36e5) if (t >= E.start && new Date(t).getHours() % (narrow ? 24 : 12) === 0) tk.push(t);
    // Team names next to the line ends, moved apart when they would overlap
    const lab = [...E.teams].sort((a, b) => b.ehb - a.ehb).map((t) => ({ t, y: y(t.ehb) + 4 })); lab.forEach((l, i) => { if (i && l.y < lab[i - 1].y + 17) l.y = lab[i - 1].y + 17; });
    box.innerHTML = `<svg width="${w}" height="${h}" role="img" aria-label="Hours bossed over time. ${E.teams.map((t) => esc(t.name) + " ended on " + t.ehb).join(", ")}.">
      ${Array.from({ length: Math.round(max / gap) + 1 }, (_, i) => i * gap).map((v) => `<line x1="${L}" x2="${w - R}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join("")}
      ${tk.map((t) => `<text x="${x((t - E.start) / (E.end - E.start) * n)}" y="${h - 8}" text-anchor="middle">${wk.format(t)}</text>`).join("")}
      ${E.teams.map((t) => `<path d="M${E.series[t.id].map((v, i) => x(i).toFixed(1) + " " + y(v).toFixed(1)).join("L")}" fill="none" stroke-width="2" stroke-linejoin="round" style="stroke:${TC[t.id]}"/><circle cx="${x(n)}" cy="${y(t.ehb)}" r="4" style="fill:${TC[t.id]}"/>`).join("")}${narrow ? "" : lab.map((l) => `<text x="${x(n) + 10}" y="${l.y}" class="lbl">${esc(l.t.name)}</text>`).join("")}
      <line class="cross" y1="${T}" y2="${h - Bm}" hidden/><rect x="${L}" y="${T}" width="${w - L - R}" height="${h - T - Bm}" fill="transparent"/></svg>`;
    const s = $("svg", box), cr = $(".cross", s);
    s.onpointermove = (e) => { const r = s.getBoundingClientRect(), i = Math.max(0, Math.min(n, Math.round((e.clientX - r.left - L) / (w - L - R) * n))); cr.removeAttribute("hidden"); cr.setAttribute("x1", x(i)); cr.setAttribute("x2", x(i)); showTip(`<b>${wk.format(E.ts[i])}</b>` + [...E.teams].sort((a, b) => E.series[b.id][i] - E.series[a.id][i]).map((t) => `<span>${dot(t.id)}${esc(t.name)} <b>${dec(E.series[t.id][i])}</b></span>`).join(""), e); };
    s.onpointerleave = () => { cr.setAttribute("hidden", ""); tip.hidden = true; };
  };
  const ro = new ResizeObserver(draw); ro.observe(box);
}
function tMvp(el) {
  el.innerHTML = '<p class="note">Points of a tile are shared between the people in the drop, as on the bingo site.</p><div></div>';
  grid(el.lastChild, { rows: E.players, find: (p) => p.name, sort: 3, unit: "player", cols: [
    { h: "#", v: (p, i) => i + 1, c: "faint" }, { h: "Player", v: (p) => who(p.name), s: (p) => p.name.toLowerCase() }, { h: "Team", v: (p) => dot(p.team) + esc(team[p.team].name), c: "nw", s: (p) => team[p.team].name },
    { h: "Tile points", v: (p) => dec(p.pts), s: (p) => p.pts, c: "r n" }, { h: "Drops", v: (p) => p.drops, s: (p) => p.drops, c: "r n" }, { h: "EHB", v: (p) => p.ehb ? dec(p.ehb) : "not recorded", s: (p) => p.ehb, c: "r n" }, { h: "Most time at", v: (p) => p.top[0] ? ico(bossIcon(p.top[0].m)) + esc(bossName(p.top[0].m)) : "", c: "nw" }] });
}
const luckSum = (l) => sum(l.rows, (r) => r.due - r.h);
function tLuck(el) {
  const draw = () => {
    const l = E.luck.find((x) => x.team === ev.luck), R = l.rows.map((r) => ({ ...r, d: r.due - r.h })).sort((a, b) => b.d - a.d), mx = Math.max(...E.luck.flatMap((q) => q.rows.map((r) => Math.abs(r.due - r.h))));
    el.innerHTML = `<div class="luck-t" style="grid-template-columns:repeat(auto-fit,minmax(220px,1fr))">${E.teams.map((t) => { const s = luckSum(E.luck.find((x) => x.team === t.id)); return `<button data-l="${t.id}" aria-pressed="${ev.luck === t.id}"><span>${dot(t.id)}${esc(t.name)}</span><b>${s > 0 ? "+" : ""}${dec(s)} h</b><em>${s >= 0 ? "Luckier than average" : "Unluckier than average"}</em></button>`; }).join("")}</div>
    <p class="note">Hours their drops were worth, minus the hours they spent${E.over ? " until the tile was finished. It leans towards lucky, because counting stops at the drop that finishes a tile" : " in the whole event"}. Tiles without a known drop rate are left out.</p>
    <ol class="div">${R.map((r) => `<li data-tip="${esc(E.tiles[r.i].n)}: ${plural(r.got, "drop")}, ${r.exp} expected. ${dec(r.h)} hours spent."><span class="b-n">${ico(E.tiles[r.i].ic)}${esc(E.tiles[r.i].n)}${r.done ? "" : ' <span class="faint">not finished</span>'}</span><span class="axis"><i class="${r.d >= 0 ? "pos" : "neg"}" style="width:${Math.abs(r.d) / mx * 50}%"></i></span><b>${r.d > 0 ? "+" : ""}${dec(r.d)} h</b></li>`).join("")}</ol>`;
  };
  el.onclick = (e) => { const b = e.target.closest("[data-l]"); if (b) { ev.luck = +b.dataset.l; draw(); } };
  draw();
}
function tFun(el) {
  const f = E.fun, L = E.luck.flatMap((l) => l.rows.map((r) => ({ ...r, team: l.team, d: r.due - r.h }))).sort((a, b) => b.d - a.d), hi = L[0], lo = L.at(-1), mx = E.bosses[0]?.h || 1, tn = (id) => dot(id) + esc(team[id].name), T = E.tiles;
  const it = (on, i, t, sub, by) => on ? `<li>${ico(i?.())}<div><h3>${sub}</h3><p>${t()}</p><span>${by()}</span></div></li>` : "";
  el.innerHTML = `<ul class="fun">
    ${it(f.grind, () => bossIcon(f.grind.m), () => `${num(f.grind.kc)} ${esc(bossName(f.grind.m))}`, "Longest grind", () => `${who(f.grind.who)}, ${dec(f.grind.h)} hours`)}
    ${it(f.val, () => f.val.icon, () => esc(f.val.item), "Most valuable drop", () => `${names(f.val.who)}, ${gp(f.val.v * 1e6)}`)}
    ${it(hi, () => T[hi.i].ic, () => esc(T[hi.i].n), "Luckiest tile", () => `${tn(hi.team)}, ${dec(hi.d)} hours ahead`)}
    ${it(lo && lo.d < 0, () => T[lo.i].ic, () => esc(T[lo.i].n), "Driest tile", () => `${tn(lo.team)}, ${dec(-lo.d)} hours behind`)}
    ${it(f.first, () => T[f.first.i].ic, () => esc(T[f.first.i].n), "First tile", () => `${tn(f.first.team)}, after ${num((f.first.t - E.start) / 6e4)} minutes`)}
    ${it(f.last, () => T[f.last.i].ic, () => esc(T[f.last.i].n), "Last tile", () => `${tn(f.last.team)}, ${dec((E.end - f.last.t) / 36e5)} hours before the end`)}
    ${it(f.most, null, () => plural(f.most.n, "boss").replace("bosss", "bosses"), "Most places visited", () => who(f.most.who))}
    ${it(f.busy, null, () => `${f.busy.n} drops in one hour`, "Busiest hour", () => wk.format(E.start + f.busy.h * 36e5))}
  </ul>
  <section><div class="sec-h"><h2>Where the time went</h2><span class="faint">Top 10 of ${E.nBoss} bosses</span></div><ol class="bars">${E.bosses.map((b) => `<li><span class="b-n">${ico(bossIcon(b.m))}${esc(bossName(b.m))}</span><span class="track"><i style="width:${b.h / mx * 100}%"></i></span><b>${dec(b.h)} h</b><span class="b-i faint">${num(b.kc)} KC</span></li>`).join("")}</ol></section>`;
}

/* ---------- Members ---------- */
function membersPage() {
  main.innerHTML = head("Members") + '<div class="wrap body"><div id="tab"></div></div>';
  fill($("#tab"), users(), (l, el) => {
    grid(el, { rows: l, find: (u) => [u.displayName, ...u.rsns, nation(u) && land.of(nation(u))].join(" "), sort: 1, tie: (a, b) => b.points - a.points || b.diaryPoints - a.diaryPoints, per: 50, unit: "member", cols: [
      { h: "Member", v: (u) => ava(u.displayName) + who(u.displayName) + flag(u), s: (u) => u.displayName.toLowerCase(), c: "nw" }, { h: "Rank", v: (u) => rankIcon(u.rank_name) + esc(cap(u.rank_name)), s: (u) => +u.rankId, c: "nw" },
      { h: "Points", v: (u) => num(+u.points || 0), s: (u) => +u.points || 0, c: "r n" }, { h: "This month", v: (u) => num(+u.points_current_month_to_today || 0), s: (u) => +u.points_current_month_to_today || 0, c: "r n hide-s" }, { h: "Diary points", v: (u) => u.diaryPoints || 0, s: (u) => +u.diaryPoints || 0, c: "r n hide-s" },
      { h: "Account", v: (u) => esc(u.rsns.join(", ")), c: "mu hide-s" }, { h: "Joined", v: (u) => date(Date.parse(u.joinDate)), s: (u) => Date.parse(u.joinDate) || 0, c: "nw hide-s" }] });
  });
}

/* ---------- Profile ---------- */
const PR_TABS = [["overview", "Overview"], ["drops", "Drops"], ["points", "Points"], ["log", "Collection log"], ["pbs", "PBs"], ["bosses", "Bosses"], ["diary", "Diary"], ["events", "Events"], ["activity", "Activity"]];
const PR_DRAW = { overview: pOver, drops: pDrops, points: pPoints, log: pLog, pbs: pPbs, bosses: pBosses, diary: pDiary, events: pEvents, activity: pActivity };
const perRsn = async (u, f) => { const r = await Promise.allSettled(u.rsns.map((n) => missing(f(n)).then((d) => d && { rsn: n, d }))); const ok = r.map((x) => x.value).filter(Boolean); if (!ok.length && r.some((x) => x.status === "rejected")) throw new Error("source down"); return ok; };
const accounts = (u) => perRsn(u, rpAccount);
const womOf = (u) => perRsn(u, (n) => wom("/players/" + enc(n)));
// The type of an account. RuneProfile has it from the game itself. WiseOldMan has it from the hiscores, for those who are not on RuneProfile
const typeOf = (n) => rpAccount(n).catch(() => null).then((d) => d?.full.accountType?.name || missing(wom("/players/" + enc(n))).then((p) => p?.type));
const yearOf = (u) => { const y = new Date().getFullYear(), q = `startDate=${y}-01-01T00:00:00.000Z&endDate=${new Date(new Date().setUTCHours(24, 0, 0, 0)).toISOString()}`; return perRsn(u, (n) => wom(`/players/${enc(n)}/gained?${q}`)); };
const monthOf = (u) => { const d = new Date(), q = monthRange(d.getUTCFullYear(), d.getUTCMonth()); return perRsn(u, (n) => wom(`/players/${enc(n)}/gained?${q}`)); };
const bossRows = async (u) => {
  const [w, y, mo] = await Promise.all([womOf(u), yearOf(u).catch(() => []), monthOf(u).catch(() => [])]), o = {}, e = (m) => o[m] ??= { m, kc: 0, h: 0, ykc: 0, yh: 0, mkc: 0, mh: 0 };
  for (const { d } of w) for (const [m, b] of Object.entries(d.latestSnapshot?.data.bosses || {})) if (b.kills > 0) { e(m).kc += b.kills; e(m).h += b.ehb; }
  for (const [l, kc, h] of [[y, "ykc", "yh"], [mo, "mkc", "mh"]]) for (const { d } of l) for (const [m, b] of Object.entries(d.data.bosses)) if (b.kills.gained > 0) { e(m)[kc] += b.kills.gained; e(m)[h] += Math.max(0, b.ehb.gained); }
  return Object.values(o).sort((a, b) => b.h - a.h);
};
const mineOf = (u) => drops().then((l) => memberDrops(l, u.displayName));
const RAIDS = /chambers|theatre|tombs|fractured/;
// A tier counts when it is claimed, so somebody can have points and no tier yet
const diaryLine = (u) => u.flavourText || +u.diaryPoints ? `${esc(u.flavourText || "None claimed yet")}, <span class="nw">${plural(+u.diaryPoints || 0, "point")}</span>` : "Not started";
function player(n, tab = "overview", ...rest) {
  const u = userOf(n);
  if (!u) { main.innerHTML = head("Member not found", `Nobody in the clan is called ${esc(n)}. They may have left or changed their name.`) + '<div class="wrap body"><a class="btn" href="#members">All members</a></div>'; return; }
  document.title = u.displayName + ", Sanity";
  if (main.dataset.on === "p" + u.displayName && $("#tab")) { $$(".tabs a").forEach((a) => a.toggleAttribute("aria-current", a.dataset.tab === tab)); return (PR_DRAW[tab] || pOver)(freshTab(), u, ...rest); }
  main.dataset.on = "p" + u.displayName;
  const [back, front] = scene("night", u.displayName.length + 4, 1600, 560, 0.5);
  main.innerHTML = `
  <section class="poster prof">${back}<span id="bd"></span>${front}
    <div class="wrap prof-in">
      <div class="prof-t"><h1 class="huge fit">${esc(u.displayName)}</h1><p class="rk">${flag(u)}${rankIcon(u.rank_name).replace("rk-i", "rk-i big-i")}${esc(cap(u.rank_name))}<span>${num(+u.points || 0)} points</span></p>
        <div class="roles" id="roles"></div><div id="goal"></div>
        <dl class="kv"><div><dt>Account${u.rsns.length > 1 ? "s" : ""}</dt><dd>${u.rsns.map((n) => `<span class="nw" data-rsn="${esc(n)}">${esc(n)}</span>`).join(", ") || "Unknown"}</dd></div><div><dt>Joined</dt><dd>${date(Date.parse(u.joinDate))}</dd></div><div><dt>Total level</dt><dd id="lvl">-</dd></div><div><dt>Combat achievements</dt><dd id="ca">-</dd></div><div><dt>Clan diary</dt><dd>${diaryLine(u)}</dd></div></dl>
        <div class="row">${hasWrapped ? `<a class="btn" href="${wrapLink(u.displayName)}">Wrapped ${WRAP_YEAR}</a>` : ""}<span class="row" id="ext"></span></div></div>
      <div class="model" ${u.rsns.length ? `data-model="${esc(u.rsns.join("|"))}"` : ""}><p class="model-note">Loading character</p><button class="model-pause" hidden></button></div>
    </div>
  </section>
  <div class="wrap body">
    <dl class="figs wide six"><div><dt>EHB, all time</dt><dd id="f1">-</dd></div><div><dt>EHB in ${new Date().getFullYear()}</dt><dd id="f2">-</dd></div><div><dt>EHB in ${month.format(new Date())}</dt><dd id="f5">-</dd></div><div><dt>Collection log</dt><dd id="f3">-</dd></div><div><dt>Clan drops</dt><dd id="f4">-</dd></div></dl>
    ${tabs(PR_TABS, tab, link(n)).replace("</nav>", `<span class="tab-n">${ava(u.displayName)}${esc(u.displayName)}</span></nav>`)}<div id="tab"></div>
  </div>`;
  avatars();
  $$("[data-rsn]").forEach((e) => typeOf(e.dataset.rsn).then((t) => e.insertAdjacentHTML("afterbegin", iron(t))).catch(() => {}));
  const put = (id, p) => fill($(id), p, (v, el) => { if (v) el.innerHTML = v; }, "");
  put("#roles", api("/roleicons", 10).then(({ roles, members }) => roles.filter((r) => (members[u.displayName] || []).includes(r.id)).map((r) => `<img src="${esc(r.icon)}" alt="${esc(r.name)}" data-tip="${esc(r.name)}" onerror="this.remove()">`).join("")));
  put("#goal", api("/ranks", 60).then((x) => {
    const g = nextRanks(u, rows(x)), bar = (t, a, b) => `<div><span><b>${t}</b>${num(a)} of ${num(b)}</span><div class="track thin"><i style="width:${Math.min(100, a / b * 100)}%"></i></div></div>`, P = +u.points || 0;
    if (g.trial) return "<p>In trial</p>"; if (g.max) return "<p>Highest rank</p>";
    const same = g.points && g.diary && g.points.pointRequirement === g.diary.pointRequirement;
    return `<div class="goals">${g.points ? bar(`Next: ${cap(g.points.name)}${same ? " or " + cap(g.diary.name) : ""}, points`, P, g.points.pointRequirement) : ""}${g.diary ? (same ? "" : bar(`Next: ${cap(g.diary.name)}, points`, P, g.diary.pointRequirement)) + bar(`${cap(g.diary.name)}, diary points or ${plural(g.diary.masterDiaryRequirement, "master")}`, +u.diaryPoints || 0, g.diary.diaryPointRequirement) : ""}</div>`;
  }));
  fill($("#ext"), accounts(u).then((l) => l.map((x) => ({ rsn: x.rsn, d: x.d.full }))), (l) => {
    const a = l[0]; if (!a) { $("#f3").textContent = "-"; return; }
    $("#lvl").textContent = num(Math.max(...l.map((x) => sum(x.d.skills, (s) => s.level)))); $("#ca").textContent = a.d.combatAchievementTierReached || "None yet";
    const best = l.reduce((p, c) => c.d.collectionLog.obtained > p.d.collectionLog.obtained ? c : p), c = best.d.collectionLog;
    $("#f3").innerHTML = c.obtained ? `${num(c.obtained)}<small> of ${num(c.total)}</small>` : "-";
    $("#ext").innerHTML = `<a class="btn ghost" href="https://www.runeprofile.com/${enc(a.rsn)}" target="_blank" rel="noopener">Open on RuneProfile</a>`;
  }, "");
  put("#f1", womOf(u).then((l) => l.length ? num(sum(l, (x) => x.d.ehb || 0)) : "-"));
  const gainedEhb = (l) => sum(l, (x) => Math.max(0, x.d.data.computed?.ehb?.value.gained || 0));
  put("#f2", yearOf(u).then((l) => l.length ? num(gainedEhb(l)) : "-"));
  // With one decimal, like the list on the front page
  put("#f5", monthOf(u).then((l) => l.length ? dec(gainedEhb(l)) : "-"));
  put("#f4", mineOf(u).then((l) => num(l.length)));
  // Behind the character: the boss this member hunted most outside the raids
  fill($("#bd"), bossRows(u).then((l) => { const b = l.find((x) => BOSS_ART[x.m] && !RAIDS.test(x.m)) || l.find((x) => BOSS_ART[x.m]); return b ? bossM(b.m, 900, "boss") : ""; }), (v, el) => { el.outerHTML = v; }, "");
  (PR_DRAW[tab] || pOver)($("#tab"), u, ...rest);
}
// Under a missing character, and wherever RuneProfile is missing: how to get it. Opens on hover, focus or a tap.
const rpInvite = (rsns, text = "No character yet", id = "rp-how") => `<span class="rp-more"><button aria-describedby="${id}">${text} <i aria-hidden="true">?</i></button><span class="rp-box" id="${id}" role="tooltip"><b>Are you ${esc(nameOf(rsns[0]))}?</b> Show your character, collection log and drops here:<span>1. Install <b>RuneProfile</b> from the Plugin Hub in RuneLite and log in with ${esc(rsns.length > 1 ? rsns.slice(0, -1).join(", ") + " or " + rsns.at(-1) : rsns[0])}.</span><span>2. Open your collection log and click the RuneProfile button in it.</span><span>3. Open the RuneProfile panel and click Update Player Model.</span><a href="https://www.runeprofile.com/info/guide" target="_blank" rel="noopener">RuneProfile guide</a></span></span>`;
// What RuneProfile saw, joined with the clan's own drops
const rpTime = (s) => Date.parse(s.replace(" ", "T").replace(/(\.\d{3})\d*/, "$1") + (/(Z|[+-]\d\d:?\d\d)$/.test(s) ? "" : "Z"));
async function dropRows(u, list) {
  const [acts, mine] = await Promise.all([accounts(u).catch(() => []), list || mineOf(u)]);
  const L = [], used = new Set(), t0 = (x) => rpTime(x.createdAt);
  for (const x of acts.flatMap((a) => a.d.activities).sort((p, q) => (q.type === "valuable_drop") - (p.type === "valuable_drop"))) {
    const t = t0(x), same = L.find((r) => r.icon === x.data.itemId && Math.abs(r.t - t) < 12e4);
    if (same) { same.clog ||= x.type === "new_item_obtained"; same.pet ||= x.type === "pet_obtained"; same.v ??= x.data.value; continue; }
    const k = normDrop(x.enriched?.itemName), pet = petOf(x.enriched?.itemName), d = mine.filter((q) => { if (used.has(q.id) || Math.abs(q.t - t) > 864e5) return false; const n = normDrop(q.notes); return n === k || (pet && petOf(q.notes) === pet) || (n.length > 5 && (k.startsWith(n) || n.startsWith(k))) || n.endsWith(k); }).sort((a, b) => Math.abs(a.t - t) - Math.abs(b.t - t))[0];
    if (d) used.add(d.id);
    L.push({ t, item: x.enriched?.itemName || "Unknown item", icon: x.data.itemId, v: x.data.value || null, clog: x.type === "new_item_obtained", pet: x.type === "pet_obtained" || !!pet, d });
  }
  for (const d of mine) if (!used.has(d.id) && !/\bpb\b|diary/i.test(d.notes)) L.push({ t: d.t, item: d.notes, icon: itemId(d.notes), v: d.v * 1e6, pet: isPet(d.notes), d });
  return L.sort((a, b) => b.t - a.t);
}
const tags = (r) => (r.pet ? '<em class="tag pet">Pet</em>' : "") + (r.clog ? '<em class="tag">New in log</em>' : "");
const dropRow = (r, u) => { const w = (r.d?.who || []).filter((x) => normName(x) !== normName(u.displayName)); return `<li class="${r.pet ? "pet" : r.v >= 1e7 ? "v3" : r.v >= 1e6 ? "v2" : ""}">${ico(r.icon)}<div class="d-main"><b>${esc(r.item)}</b><span>${ago(r.t)}${w.length ? ", with " + w.map(who).join(", ") : ""} ${tags(r)}</span></div><span class="val">${r.v ? gp(r.v) : ""}</span><div class="d-end">${r.d ? proof(r.d) : r.pet || r.v >= 2.5e6 ? '<span class="proof missing">Not submitted</span>' : ""}</div></li>`; };
const dropList = (L, u) => `<ul class="drops">${L.map((r) => dropRow(r, u)).join("") || '<li class="empty">Nothing here yet.</li>'}</ul>`;
const DF = { all: ["All", () => 1], val: ["Valuable drops", (r) => r.v >= 1e6], log: ["Collection log", (r) => r.clog || r.pet], sub: ["Submitted", (r) => r.d] };
function pDrops(el, u) {
  fill(el, dropRows(u), (R) => {
    const st = { f: "all", n: 30 };
    const draw = () => { const L = R.filter(DF[st.f][1]); el.innerHTML = `${seg(Object.entries(DF).map(([k, [n]]) => [k, n]), st.f, "f", "Filter")}<p class="faint">Frame colours as in RuneLite: orange from 1M, pink from 10M. Yellow is a pet.</p>${dropList(L.slice(0, st.n), u)}${L.length > st.n ? '<button class="more">Show more</button>' : ""}`; };
    el.onclick = (e) => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.f) { st.f = b.dataset.f; st.n = 30; } else st.n += 30; draw(); };
    draw();
  }, BIG);
}
/* ---------- A line over time ---------- */
const CLOCK = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600];
const niceGap = (span, n, clock) => { const p = 10 ** Math.max(0, Math.floor(Math.log10(span / n))); return (clock ? CLOCK : [1, 2, 5, 10, 20].map((k) => k * p)).find((g) => span / g <= n) || span; };
// Dates under the line, at most n: days for a short time, otherwise the first of a month
function dateTicks(a, b, n) {
  const days = (b - a) / 864e5, o = [], d = new Date(a);
  if (days < 75) {
    const g = [1, 2, 4, 7, 14, 21].find((x) => days / x <= n) || 30;
    for (d.setHours(24, 0, 0, 0); d <= b; d.setDate(d.getDate() + g)) o.push([+d, dayM.format(d)]);
  } else {
    const g = [1, 2, 3, 6, 12, 24].find((x) => days / 30.4 / x <= n) || 36;
    for (let i = Math.ceil((d.getFullYear() * 12 + d.getMonth() + 1) / g) * g, t; (t = new Date(Math.floor(i / 12), i % 12, 1)) <= b; i += g) o.push([+t, i % 12 ? monS.format(t) : String(t.getFullYear())]);
  }
  return o;
}
/* pts: [{ t, v }], oldest first. step: a number stays the same until the next change. marks: dashed lines with a name, such as the next rank.
   dots: times you can click, which calls on(dot). now: the dot that is chosen.
   pins: [{ t, pic, n, sub }], small pictures in a row at the top, each with a line down to the graph. n and sub are the text you get by pointing at it. */
function lineChart(box, { pts, from, to, fmt, axis = fmt, clock, step, marks = [], dots = [], pins = [], now, on, tips, say }) {
  const a = Math.max(from, pts[0].t), at = (t) => { let i = pts.length - 1; while (i && pts[i].t > t) i--; const p = pts[i], q = pts[i + 1]; return step || !q || p.t > t ? p.v : p.v + (q.v - p.v) * (t - p.t) / (q.t - p.t); };
  const P = [{ t: a, v: at(a) }, ...pts.filter((p) => p.t > a && p.t < to), { t: to, v: at(to) }], V = [...P, ...dots].map((p) => p.v);
  let lo = V.reduce((x, y) => Math.min(x, y)), hi = V.reduce((x, y) => Math.max(x, y)); if (hi - lo < 1) { lo = Math.max(0, lo - 1); hi++; }
  // A mark far outside the line would press the line flat, so it is left out
  const span = hi - lo, M = marks.filter((m) => m.v > lo - span * .8 && m.v < hi + span * 1.5);
  for (const m of M) { lo = Math.min(lo, m.v); hi = Math.max(hi, m.v); }
  const gap = niceGap(hi - lo, 4, clock), y0 = Math.floor(lo / gap) * gap, y1 = Math.ceil(hi / gap) * gap, H = 300, L = 56, R = 16, T = pins.length ? 44 : 22, B = 28;
  const draw = () => {
    if (!box.isConnected) return ro.disconnect();
    const w = box.clientWidth; if (!w) return;
    const x = (t) => L + (w - L - R) * (t - from) / (to - from), y = (v) => T + (H - T - B) * (1 - (v - y0) / (y1 - y0)), f = (n) => n.toFixed(1), taken = [], G = [];
    // Of pins that would overlap only the last one is drawn. Its text names them all
    for (const p of [...pins].sort((p, q) => q.t - p.t)) { const g = G.at(-1); if (g && g.x - x(p.t) < 26) g.l.unshift(p); else G.push({ x: x(p.t), t: p.t, v: at(p.t), l: [p] }); }
    // The name of a mark goes where nothing runs through it: above or below the mark, right or left. The line of a pin is the least bad
    const named = (m) => {
      const my = y(m.v), wide = m.n.length * 7 + 8, spots = [[1, my - 7], [1, my + 16], [0, my - 7], [0, my + 16]].filter(([, b]) => b > T - 6 && b < H - B - 2);
      const left = (r) => r ? w - R - wide : L, free = ([r, b]) => { const x0 = left(r), t0 = from + (x0 - L) / (w - L - R) * (to - from), t1 = from + (x0 + wide - L) / (w - L - R) * (to - from), Y = [...P.filter((p) => p.t > t0 && p.t < t1).map((p) => p.v), ...(t1 > a ? [at(Math.max(a, t0)), at(t1)] : [])].map(y); return (!Y.length || Math.max(...Y) < b - 14 || Math.min(...Y) > b + 5) && !taken.some((q) => q[0] === r && Math.abs(q[1] - b) < 16); };
      const F = spots.filter(free), s = F.find(([r, b]) => !G.some((g) => g.x > left(r) - 5 && g.x < left(r) + wide + 5 && y(g.v) > b - 14)) || F[0] || spots[0]; taken.push(s); return `<text class="on" x="${s[0] ? w - R - 2 : L + 4}" y="${f(s[1])}" text-anchor="${s[0] ? "end" : "start"}">${esc(m.n)}</text>`;
    };
    const line = P.map((p, i) => i ? (step ? `H${f(x(p.t))}V` : `L${f(x(p.t))} `) + f(y(p.v)) : `M${f(x(p.t))} ${f(y(p.v))}`).join("");
    box.innerHTML = `<svg width="${w}" height="${H}" role="img" aria-label="${esc(say)}">
      ${Array.from({ length: Math.round((y1 - y0) / gap) + 1 }, (_, i) => y0 + i * gap).map((v) => `<line x1="${L}" x2="${w - R}" y1="${f(y(v))}" y2="${f(y(v))}" class="grid"/><text x="${L - 9}" y="${f(y(v) + 4)}" text-anchor="end">${axis(v)}</text>`).join("")}
      ${dateTicks(from, to, w < 520 ? 4 : 7).filter(([t]) => x(t) < w - 24 && x(t) > L + 6).map(([t, n]) => `<text x="${f(x(t))}" y="${H - 8}" text-anchor="middle">${n}</text>`).join("")}
      ${M.map((m) => `<line x1="${L}" x2="${w - R}" y1="${f(y(m.v))}" y2="${f(y(m.v))}" class="mark"/>`).join("")}${G.map((g) => `<line x1="${f(g.x)}" x2="${f(g.x)}" y1="27" y2="${f(y(g.v))}" class="pin"/>`).join("")}${M.map(named).join("")}
      ${dots.length ? "" : `<path d="${line}V${f(y(y0))}H${f(x(a))}Z" class="wash"/>`}<path d="${line}" class="line"/>
      ${G.map((g) => `<circle cx="${f(g.x)}" cy="${f(y(g.v))}" r="4" class="d pb"/><image href="${esc(g.l.at(-1).pic)}" x="${f(g.x - 11)}" y="2" width="22" height="22" onerror="this.remove()"/>`).join("")}
      ${[...dots].sort((p, q) => p.pb - q.pb).map((d) => `<circle cx="${f(x(d.t))}" cy="${f(y(d.v))}" r="${d.pb ? 6 : 5}" class="${d.pb ? "d pb" : "d"}"/>`).join("")}${now ? `<circle cx="${f(x(now.t))}" cy="${f(y(now.v))}" r="10" class="now"/>` : ""}
      <line class="cross" y1="${T}" y2="${H - B}" hidden/><circle class="hot" r="${dots.length ? 10 : 5}" hidden/></svg>`;
    const s = $("svg", box), cr = $(".cross", s), h = $(".hot", s);
    const near = (e) => { const b = s.getBoundingClientRect(), px = e.clientX - b.left, py = e.clientY - b.top, far = (d) => Math.hypot(x(d.t) - px, y(d.v) - py), d = dots.reduce((p, q) => far(q) < far(p) ? q : p); return far(d) < 48 ? d : null; };
    s.onpointermove = (e) => {
      let d;
      if (dots.length) { d = near(e); s.style.cursor = d ? "pointer" : ""; if (!d) return off(); }
      else { const px = e.clientX - s.getBoundingClientRect().left, g = G.find((g) => Math.abs(g.x - px) < 13), t = g ? g.t : Math.max(a, Math.min(to, from + (px - L) / (w - L - R) * (to - from))); d = { t, v: at(t), g }; cr.removeAttribute("hidden"); cr.setAttribute("x1", x(t)); cr.setAttribute("x2", x(t)); }
      h.removeAttribute("hidden"); h.setAttribute("cx", x(d.t)); h.setAttribute("cy", y(d.v)); showTip(tips ? tips(d) : `${(d.g?.l || []).map((p, i, l) => l.length > 1 ? `<span>${esc(p.n)}, ${date(p.t)}</span>` : `<b>${esc(p.n)}</b><span>${esc(p.sub)}</span>`).join("")}<b>${fmt(d.v)}</b><span>${date(d.t)}</span>`, e);
    };
    const off = s.onpointercancel = () => { cr.setAttribute("hidden", ""); h.setAttribute("hidden", ""); tip.hidden = true; };
    // A finger cannot point, so a tap shows the text too. It stays until you tap somewhere else or scroll
    s.onpointerleave = (e) => { if (dots.length || e.pointerType !== "touch") off(); };
    if (!dots.length) s.onpointerdown = s.onpointermove;
    if (dots.length) s.onclick = (e) => { const d = near(e); tip.hidden = true; if (d) on(d); };
  };
  const ro = new ResizeObserver(draw); ro.observe(box);
  return { pick: (d) => { now = d; draw(); } };
}

/* The overview: progress, activity, combat achievements, pets and the collection log */
function pOver(el, u) {
  const me = link(u.displayName);
  el.innerHTML = `<div class="ov"><div><section class="panel" id="o-g"></section><section id="o-a"></section></div>
    <aside><section id="o-c"></section><section id="o-p"></section><section id="o-l"><div class="sec-h"><h2>Collection log</h2><a href="${me}/log">Open</a></div><div></div></section></aside></div>
  <section class="top5"><div class="sec-h"><h2>Top bosses</h2><a href="${me}/bosses">All bosses</a></div><div id="o1"></div></section>`;
  pGraph($("#o-g"), u); pFeed($("#o-a"), u); pAchievements($("#o-c"), u); pPets($("#o-p"), u);
  fill($("#o-l > div:last-child"), logsOf(u), (l, x) => { const g = l[0].log; x.innerHTML = `<ol class="rank">${g.tabs.map((t) => `<li><div><a class="who" href="${me}/log/${enc(t.name)}">${esc(t.name)}</a><b>${t.obtained} <small>of ${t.total}</small></b></div><div class="track thin"><i style="width:${t.obtained / t.total * 100}%"></i></div></li>`).join("")}</ol>${l[0].drops ? '<p class="faint">From submitted drops, because there is no RuneProfile log yet.</p>' : ""}`; });
  fill($("#o1"), bossRows(u), (l, x) => { x.innerHTML = l.length ? `<ol class="cards">${l.slice(0, 5).map((b) => `<li><div class="c-art">${bossM(b.m, 400)}</div><b>${num(b.h)}<small> EHB</small></b><span>${esc(bossName(b.m))}</span><em>${num(b.kc)} KC</em></li>`).join("")}</ol>` : '<p class="note">Not on WiseOldMan yet.</p>'; });
}
// The chosen graph and period stay the same when you open the next member
const GRAPH = { m: "points", r: "365" }, GM = { points: "Points", ehb: "EHB", collections_logged: "Collection log" }, GR = { 90: "90 days", 365: "1 year", all: "All time" }, UNIT = { points: "points", ehb: "EHB", collections_logged: "log slots" };
async function graphData(u, m) {
  if (m === "points") {
    const [l, r, c] = await Promise.all([points(), api("/ranks", 60).then(rows), rankLog().catch(() => [])]), mine = r.find((x) => +x.id === +u.rankId), next = nextRanks(u, r).points;
    return { pts: pointLine(u, l), step: true, marks: [next, mine].filter((x) => +x?.pointRequirement).map((x) => ({ v: +x.pointRequirement, n: `${cap(x.name)} ${num(+x.pointRequirement)}` })), pins: rankSteps(c, u.displayName).map((x) => ({ t: x.t, pic: rankPic(x.to), n: `${x.b > x.a ? "Up" : "Down"} to ${cap(x.to)}`, sub: `From ${cap(x.was)}` })), start: Date.parse(u.joinDate) < OLD_PB ? "Points from before October 2023 have no dates, so the line starts there." : "" };
  }
  const l = (await Promise.all(u.rsns.map((n) => womLine(n, m)))).filter((x) => x.length);
  // Hours of main and alts are added up. A collection log belongs to one account, so that is the fullest one
  return m === "ehb" ? { pts: addLines(l), note: l.length > 1 ? "Main and alts together, from WiseOldMan." : "From WiseOldMan." } : { pts: l.sort((a, b) => b.at(-1).v - a.at(-1).v)[0] || [], step: true, note: "From WiseOldMan." };
}
function pGraph(el, u) {
  const draw = () => {
    el.innerHTML = `<div class="sec-h"><h2>Progress</h2><div class="g-s">${seg(Object.entries(GM), GRAPH.m, "m", "What to show")}${seg(Object.entries(GR), GRAPH.r, "r", "Period")}</div></div><div class="g-b"></div>`;
    fill($(".g-b", el), graphData(u, GRAPH.m), ({ pts, note, start, pins = [], ...o }, x) => {
      if (pts.length < 2) { x.innerHTML = `<p class="note">${GRAPH.m === "points" ? "No points yet." : "WiseOldMan has no history for this member yet."}</p>`; return; }
      const to = Date.now(), a = to - GRAPH.r * 864e5, whole = !(a > pts[0].t), from = whole ? pts[0].t : a, end = pts.at(-1).v, was = (pts.findLast((p) => p.t <= from) || pts[0]).v, up = Math.round(end - was), unit = UNIT[GRAPH.m], ups = pins.filter((p) => p.t >= from);
      const notes = [note || whole && start, GRAPH.m === "ehb" && pts.some((p, i) => i && p.t > from && p.v < pts[i - 1].v - 3) && "A sudden drop means that WiseOldMan changed its rates.", ups.some((p) => p.t < RANKS_NEW) && "Until May 2026 a rank needed fewer points."].filter(Boolean).join(" ");
      x.innerHTML = `<p class="g-n"><b>${num(end)}</b> ${unit}<span>${up < 0 ? "-" : "+"}${num(Math.abs(up))} ${whole ? "since " + date(from) : "in " + GR[GRAPH.r]}</span></p><div class="chart"></div>${notes ? `<p class="faint">${notes}</p>` : ""}`;
      lineChart($(".chart", x), { ...o, pts, from, to, pins: ups, fmt: (v) => `${num(v)} ${unit}`, axis: num, say: `${GM[GRAPH.m]} from ${date(from)} until today: from ${num(was)} to ${num(end)}.${ups.length ? ` Rank changes: ${ups.map((p) => `${p.n} on ${date(p.t)}`).join(", ")}.` : ""}` });
    }, GRAPH.m === "points" ? "Loading all points. The first time takes a few seconds" : "Loading");
  };
  el.onclick = (e) => { const d = e.target.closest("button")?.dataset; if (!d?.m && !d?.r) return; const k = d.m ? "m" : "r"; GRAPH[k] = d[k]; draw(); $(`[data-${k}="${d[k]}"]`, el).focus({ preventScroll: true }); };
  draw();
}
const CA_ICON = (n) => wikiIco(`Combat_Achievements_-_${enc(n.toLowerCase())}_tier_icon.png`);
function pAchievements(el, u) {
  el.innerHTML = '<div class="sec-h"><h2>Combat achievements</h2><span class="mu"></span></div><div></div>';
  fill(el.lastChild, accounts(u), (l, x) => {
    const f = l.map((a) => a.d.full).filter((a) => a.combatAchievements?.length).sort((a, b) => b.combatAchievementPoints - a.combatAchievementPoints)[0];
    if (!f) { x.innerHTML = `<p class="note">Combat achievements come from RuneProfile, and ${esc(u.displayName)} is not on it yet.</p>${u.rsns.length ? rpInvite(u.rsns, "How to show them here") : ""}`; return; }
    $(".mu", el).textContent = `${f.combatAchievementTierReached || "No tier"}, ${num(f.combatAchievementPoints)} points`;
    x.innerHTML = `<ul class="ca">${f.combatAchievements.map((t) => `<li class="${t.completed >= t.total ? "ok" : ""}">${CA_ICON(t.name)}<span>${esc(t.name)}</span><b>${t.completed}<small> of ${t.total}</small></b><div class="track thin"><i style="width:${t.completed / t.total * 100}%"></i></div></li>`).join("")}</ul>`;
  });
}
// Pets of the main and the alts together: from the collection log on RuneProfile, and from the clan's drop log
function pPets(el, u) {
  let logs, mine;
  const draw = () => {
    if (!el.isConnected || !logs || !(mine || logs.length)) return;
    const M = petDrops(mine || []), have = {}, L = new Map(PETS);
    for (const p of logs) for (const i of p.items) { L.set(i.name, i.id); have[i.name] = (have[i.name] || 0) + i.quantity; }
    const P = [...L].map(([n, id]) => ({ n, id, log: have[n] || 0, q: Math.max(have[n] || 0, M[n]?.length || 0), d: M[n]?.[0] })), got = P.filter((p) => p.q).length, more = P.filter((p) => p.q && !p.log).length;
    if (!logs.length && !got) return el.remove();
    const tip = (p) => esc(p.n) + (!p.q ? ", missing" : p.log ? "" : `, submitted ${date(p.d.t)}`);
    el.innerHTML = `<div class="sec-h"><h2>Pets</h2><a href="${link(u.displayName)}/${logs.length ? `log/${enc(logs[0].tab)}/${enc(logs[0].name)}` : "drops"}">${got} of ${P.length}</a></div><div class="slots pets">${P.map((p) => `<span class="slot ${p.q ? "" : "no"}" role="img" aria-label="${tip(p)}${p.q > 1 ? ", " + p.q : ""}" data-tip="${tip(p)}"><img src="https://static.runelite.net/cache/item/icon/${+p.id}.png" alt="" loading="lazy">${p.q > 1 ? `<b>${num(p.q)}</b>` : ""}</span>`).join("")}</div>${!more ? "" : `<p class="faint">${logs.length ? `${more === 1 ? "1 of these comes" : more + " of these come"} from submitted drops and ${more === 1 ? "is" : "are"} not in the RuneProfile log.` : "From submitted drops, because there is no RuneProfile log yet."}</p>`}`;
  };
  accounts(u).catch(() => []).then((l) => { logs = l.map((a) => a.d.full.collectionLog).filter((g) => g?.obtained > 0).sort((a, b) => b.obtained - a.obtained).flatMap((g) => g.tabs.flatMap((t) => t.pages.filter((p) => p.name === "All Pets").map((p) => ({ ...p, tab: t.name })))); draw(); });
  mineOf(u).catch(() => []).then((l) => { mine = l; draw(); });
}
/* Everything a member did, newest first. What is ready shows at once, and the rest joins when it is there. */
const LF = { all: ["All", () => 1], drop: ["Drops", (r) => r.k === "drop" && (r.d || r.v >= 1e6)], log: ["Log and pets", (r) => r.clog || r.pet], pb: ["PBs and diary", (r) => /^(pb|carry|diary)$/.test(r.k)], ev: ["Events and ranks", (r) => /^(event|bingo|rank)$/.test(r.k)] };
function pFeed(el, u) {
  const P = {}, st = { f: "all", n: 12 }, SRC = {
    drops: dropRows(u).then((l) => l.map((r) => ({ k: "drop", ...r }))),
    pbs: Promise.all([pbs(), api("/diarytimes", 60)]).then(([l, times]) => pbFeed(l, times, u.displayName)),
    points: pointsOf(u).then((l) => l.filter((p) => /^(carry|event|bingo|diary)$/.test(p.k))),
    ranks: rankLog().then((l) => rankSteps(l, u.displayName).filter((c) => c.b > c.a).map((c) => ({ k: "rank", ...c }))),
  };
  let wait = Object.keys(SRC).length;
  el.innerHTML = `<div class="sec-h"><h2>Activity</h2>${seg(Object.entries(LF).map(([k, [n]]) => [k, n]), st.f, "f", "Show")}</div><div></div>`;
  const draw = () => {
    const L = feedRows(P).filter(LF[st.f][1]), box = el.lastChild;
    box.innerHTML = L.length || !wait ? `<ul class="drops">${L.slice(0, st.n).map((r) => feedRow(r, u)).join("") || '<li class="empty">Nothing here yet.</li>'}</ul>` : "";
    if (wait) box.insertAdjacentHTML("beforeend", `<p class="load">${L.length ? "Loading the rest" : BIG}</p>`); else if (L.length > st.n) box.insertAdjacentHTML("beforeend", '<button class="more">Show more</button>');
  };
  el.onclick = (e) => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.f) { st.f = b.dataset.f; st.n = 12; $$("[data-f]", el).forEach((x) => x.setAttribute("aria-pressed", x === b)); } else st.n += 20; draw(); if (!b.dataset.f) $(".more", el)?.focus({ preventScroll: true }); };
  for (const k in SRC) SRC[k].then((l) => { P[k] = l; }).catch((e) => console.warn(e)).finally(() => { wait--; if (el.isConnected) draw(); });
  draw();
}
const feedRow = (r, u) => {
  if (r.k === "drop") return dropRow(r, u);
  if (r.k === "rank") return `<li><span class="ico up">${rankIcon(r.to)}</span><div class="d-main"><b>Ranked up to ${esc(cap(r.to))}</b><span>${ago(r.t)}, from ${esc(cap(r.was))}</span></div><span class="val"></span><div class="d-end"></div></li>`;
  if (r.k === "pb") { const i = pbInfo(r.p.b), w = mates(r.p, u); return `<li>${ico(bossIcon(i.m))}<div class="d-main"><b>${esc(i.n)}, ${size(r.p.n)}</b><span>${ago(r.t)}${w ? ", " + w : ""} <em class="tag">PB</em>${r.tier ? `<em class="tag">${TIERS[r.tier - 1]} diary</em>` : ""}${r.pts ? `<em class="tag">+${num(r.pts)} points</em>` : ""}</span></div><a class="val" href="${link(u.displayName)}/pbs/${i.m}/${r.p.n}">${pbTime(r.p.s)}</a><div class="d-end">${shot(r.p.img)}</div></li>`; }
  const x = pointParts(r, u);
  return `<li>${x.icon}<div class="d-main"><b>${x.name}</b><span>${[ago(r.t), ...x.sub].join(", ")}</span></div><span class="val">${x.val} <small>points</small></span><div class="d-end">${x.end}</div></li>`;
};
/* Points for everything: diary carries, events, bingo, Nitro. The log only has a note, so the note decides the kind. */
const PK = { carry: "Diary carries", event: "Events", diary: "Own diary", bingo: "Bingo", nitro: "Nitro", other: "Other", drop: "Drops" }, PK_ICON = { event: 1042, bingo: 1038 };
const pointKind = (p) => {
  const n = p.note.toLowerCase().trim();
  if (/workshop/.test(n)) return "event";
  if (/diary.*carry|carry.*diary|^diary,/.test(n)) return "carry";
  if (/,\s*-?[\d.]+\s*,\s*-?\d+$/.test(n)) return "drop";
  if (/nitro/.test(n)) return "nitro";
  if (p.p < 0 || /^[\d\s.,]*$|correction|oops|supposed to be|retrial|review/.test(n)) return "other";
  if (/diary/.test(n)) return "diary";
  return /bingo|captain|\bmvp\b/.test(n) ? "bingo" : "event";
};
const pointParts = (p, u) => {
  const { pb, drop } = sourceOf(p), i = pb && pbInfo(pb.b), x = p.note.split(","), split = x.length > 2 && /^\d+$/.test(x.at(-1).trim()) ? +x.at(-1) : 0;
  const w = (pb?.who || drop?.who || []).filter((n) => normName(n) !== normName(u.displayName)), tier = TIERS.findIndex((t) => p.note.toLowerCase().startsWith(t.toLowerCase())) + 1 || +(/diary tier (\d)/i.exec(p.note)?.[1] || 0);
  const name = p.k === "carry" ? (tier ? TIERS[tier - 1] + " diary carry" : "Diary carry") : split ? x.slice(0, -2).join(",") : /diary tier/i.test(p.note) && tier ? TIERS[tier - 1] + " diary tier" : p.note.trim() || "No note";
  return {
    icon: i ? ico(bossIcon(i.m)) : p.k === "drop" ? ico(itemId(x[0])) : tier >= 1 && tier <= 5 ? `<span class="ico">${tierIcon(tier)}</span>` : PK_ICON[p.k] ? ico(PK_ICON[p.k]) : `<span class="ico pt-${p.k}" aria-hidden="true">${PK[p.k][0]}</span>`,
    name: esc(cap1(name)), val: `${p.p < 0 ? "-" : "+"}${num(Math.abs(p.p))}`, end: pb ? shot(pb.img) : drop ? shot(drop.img, drop.id) : "",
    sub: [i && `${esc(i.n)}, ${size(pb.n)}, ${pbTime(pb.s)}`, w.length ? "with " + w.map(who).join(", ") : split > 1 ? `shared by ${split}` : ""].filter(Boolean),
  };
};
const pointRow = (p, u) => { const x = pointParts(p, u); return `<li>${x.icon}<div><b>${x.name}</b><span class="mu">${[...x.sub, date(p.t)].join(", ")}</span></div><span class="val ${p.p < 0 ? "minus" : ""}">${x.val}</span><div class="f-e">${x.end}</div></li>`; };
// The points still show when the drops cannot be loaded, only without teammates and pictures
const pointsOf = (u) => Promise.all([points(), loadSources().catch(() => {})]).then(([l]) => l.filter((p) => normName(p.n) === normName(u.displayName)).map((p) => ({ ...p, k: pointKind(p) })));
function pPoints(el, u, f) {
  fill(el, pointsOf(u), (all) => {
    const st = { f: PK[f] ? f : "rest", n: 30 }, of = (k) => all.filter((p) => k === "rest" ? p.k !== "drop" : p.k === k), old = Date.parse(u.joinDate) < Date.UTC(2023, 9, 1);
    const draw = () => {
      const L = of(st.f);
      el.innerHTML = `${seg([["rest", "All except drops"], ...Object.entries(PK)].filter(([k]) => k === "rest" || of(k).length).map(([k, n]) => [k, `${n} <small>${num(of(k).length)}</small>`]), st.f, "f", "Kind of points")}
        <p class="faint">${plural(L.length, "time")}, ${num(sum(L, (p) => p.p))} points${old ? ". Points from before October 2023 are not in this list" : ""}</p>
        <ul class="found pts-l">${L.slice(0, st.n).map((p) => pointRow(p, u)).join("") || '<li class="mu" style="display:block">No points here yet.</li>'}</ul>${L.length > st.n ? '<button class="more">Show more</button>' : ""}`;
    };
    el.onclick = (e) => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.f) { st.f = b.dataset.f; st.n = 30; } else st.n += 30; draw(); };
    draw();
  }, "Loading all points. The first time takes a few seconds");
}
function pBosses(el, u) {
  const st = { by: "h", y: "all" };
  fill(el, bossRows(u), (all) => {
    const draw = () => {
      const [hk, kk] = { all: ["h", "kc"], y: ["yh", "ykc"], m: ["mh", "mkc"] }[st.y], key = st.by === "h" ? hk : kk, B = all.filter((b) => b[key] > 0).sort((a, b) => b[key] - a[key]), mx = B[0]?.[key] || 1;
      el.innerHTML = `<div class="tools">${seg([["h", "Most EHB"], ["kc", "Most kills"]], st.by, "by", "Sort by")}${seg([["all", "All time"], ["y", new Date().getFullYear()], ["m", "This month"]], st.y, "y", "Period")}<span class="faint">${B.length} bosses, main and alts together</span></div>
      <ol class="bars">${B.map((b) => `<li><span class="b-n">${ico(bossIcon(b.m))}${esc(bossName(b.m))}</span><span class="track"><i style="width:${b[key] / mx * 100}%"></i></span><b>${st.by === "h" ? dec(b[hk]) + " h" : num(b[kk])}</b><span class="b-i faint">${st.by === "h" ? num(b[kk]) + " KC" : dec(b[hk]) + " h"}</span></li>`).join("") || '<li class="empty">No kills in this period.</li>'}</ol>`;
    };
    el.onclick = (e) => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.by) st.by = b.dataset.by; if (b.dataset.y) st.y = b.dataset.y; draw(); };
    draw();
  });
}

/* Collection log. From RuneProfile, or the raid uniques from submitted drops when there is none. */
async function logsOf(u) {
  const l = (await accounts(u).catch(() => [])).map((x) => ({ rsn: x.rsn, type: x.d.full.accountType?.name, log: x.d.full.collectionLog })).filter((x) => x.log?.obtained > 0);
  if (l.length) return l.sort((a, b) => b.log.obtained - a.log.obtained);
  const [m, mine] = await Promise.all([loadMatcher(), mineOf(u)]), pages = m.raids.map((r) => { const items = r.items.map((n) => ({ name: n, id: itemId(n), quantity: mine.filter((d) => raidItems(d.notes).has(n)).length })); return { name: r.name, counters: [], items, total: items.length, obtained: items.filter((i) => i.quantity).length }; });
  return [{ rsn: "", drops: true, log: { tabs: [{ name: "Raids", pages, total: sum(pages, (p) => p.total), obtained: sum(pages, (p) => p.obtained) }] } }];
}
function pLog(el, u, tab, page) {
  fill(el, logsOf(u), (logs) => {
    const st = { a: 0, tab: tab || "Bosses", page, item: null }; let mine = null;
    const draw = (top) => {
      const at = el.contains(document.activeElement) && Object.entries(document.activeElement.dataset).find(([k]) => "atpitem".includes(k)), { log, drops: fromDrops } = logs[st.a], T = log.tabs.find((t) => t.name === st.tab) || log.tabs[0], P = T.pages.find((p) => p.name === st.page) || T.pages[0], scroll = $(".log-l", el)?.scrollTop || 0;
      const found = mine && P.items.map((i) => ({ i, l: dropsOfItem(mine, i.name) })), by = Object.fromEntries((found || []).map((f) => [f.i.name, f.l])), sel = st.item && P.items.find((i) => i.name === st.item);
      // Every clan drop of this page, or only those of the chosen item
      const seen = new Set(), D = !mine ? [] : (sel ? by[sel.name].map((d) => ({ d, i: sel })) : found.flatMap((f) => f.l.map((d) => ({ d, i: f.i }))).filter(({ d }) => !seen.has(d.id) && seen.add(d.id))).sort((a, b) => b.d.t - a.d.t);
      const cnt = (c) => c.type === "pb" && c.value ? pbTime(c.value) : num(c.value || 0);
      el.innerHTML = `${logs.length > 1 ? seg(logs.map((x, i) => [i, iron(x.type) + esc(x.rsn)]), st.a, "a", "Account") : ""}${fromDrops ? `<p class="note">${esc(u.displayName)} has no collection log on RuneProfile yet, so this shows the raid items from submitted drops. To see the whole log here, open the collection log in the game with the RuneProfile plugin on.</p>` : ""}
      ${seg(log.tabs.map((t) => [t.name, `${esc(t.name)} ${t.obtained}/${t.total}`]), T.name, "t", "Section")}
      <select class="log-s" aria-label="Page">${T.pages.map((p) => `<option ${p === P ? "selected" : ""} value="${esc(p.name)}">${esc(p.name)}, ${p.obtained}/${p.total}</option>`).join("")}</select>
      <div class="log"><div class="log-l" role="group" aria-label="Pages">${T.pages.map((p) => `<button data-p="${esc(p.name)}" aria-pressed="${p === P}" class="${p.obtained === p.total ? "full" : p.obtained ? "" : "zero"}">${esc(p.name)}<span>${p.obtained}/${p.total}</span></button>`).join("")}</div>
      <div><div class="log-h"><h3>${esc(P.name)}</h3><span>Obtained <b>${P.obtained} of ${P.total}</b></span>${P.counters.map((c) => `<span>${esc(c.label)} <b>${cnt(c)}</b></span>`).join("")}</div>
        <div class="slots">${P.items.map((i) => `<button class="slot ${i.quantity ? "" : "no"} ${by[i.name]?.length ? "has" : ""}" data-item="${esc(i.name)}" aria-pressed="${i.name === st.item}" data-tip="${esc(i.name)}${i.quantity ? "" : ", not obtained"}" aria-label="${esc(i.name)}, ${i.quantity}">${i.id ? `<img src="https://static.runelite.net/cache/item/icon/${+i.id}.png" alt="" loading="lazy">` : ""}${i.quantity > 1 ? `<b>${num(i.quantity)}</b>` : ""}</button>`).join("")}</div>
        <div class="sub-h"><h3>${sel ? `${esc(sel.name)}: ${num(sel.quantity)} in the log, ${plural(D.length, "clan drop")}` : `Clan drops from this page${mine ? `: ${D.length}` : ""}`}</h3>${sel ? '<button class="link" data-all>Show all</button>' : '<span class="faint">Click an item to see only its drops. A blue corner means there are some.</span>'}</div>
        ${!mine ? `<p class="load">${BIG}</p>` : `<ul class="found">${D.slice(0, 40).map(({ d, i }) => { const w = d.who.filter((x) => normName(x) !== normName(u.displayName)); return `<li>${ico(i.id)}<div><b>${esc(d.notes)}</b><span class="mu">${date(d.t)}${w.length ? ", with " + w.map(who).join(", ") : ""}</span></div><span class="val">${d.v ? gp(d.v * 1e6) : ""}</span><div class="f-e">${proof(d)}</div></li>`; }).join("") || `<li class="mu" style="display:block">${sel ? (sel.quantity ? "This item is in the log, but no clan drop was submitted for it." : "Not obtained yet.") : "No clan drops from this page."}</li>`}</ul>${D.length > 40 ? '<p class="faint">The 40 newest are shown.</p>' : ""}`}
      </div></div>`;
      const ll = $(".log-l", el); ll.scrollTop = top ? 0 : scroll;
      if (at) $$(`button[data-${at[0]}]`, el).find((b) => b.dataset[at[0]] === at[1])?.focus({ preventScroll: true });
      history.replaceState(null, "", `${link(u.displayName)}/log/${enc(T.name)}/${enc(P.name)}`);
    };
    el.onclick = (e) => { const b = e.target.closest("button"); if (!b) return; const d = b.dataset; if (d.a) { st.a = +d.a; st.item = null; } else if (d.t) { st.tab = d.t; st.page = st.item = null; draw(true); return; } else if (d.p) { st.page = d.p; st.item = null; } else if (d.item) st.item = st.item === d.item ? null : d.item; else if ("all" in d) st.item = null; else return; draw(); };
    el.onchange = (e) => { if (e.target.matches(".log-s")) { st.page = e.target.value; st.item = null; draw(); } };
    draw(true);
    Promise.all([mineOf(u), loadMatcher()]).then(([l]) => { mine = l.filter((d) => !/\bpb\b|diary/i.test(d.notes)); if (el.isConnected) draw(); }).catch(() => { mine = []; if (el.isConnected) draw(); });
  });
}

/* PBs: the same bosses, order, names and time format for everybody */
const pbSizes = (all, times) => { const m = {}; for (const p of all) (m[p.b] ??= new Set()).add(p.n); for (const t of times) (m[t.name] ??= new Set()).add(+t.scale); return Object.keys(m).sort((a, b) => pbInfo(a).i - pbInfo(b).i || a.localeCompare(b)).map((b) => ({ b, ...pbInfo(b), sizes: [...m[b]].sort((x, y) => x - y) })); };
const placeTag = (r) => r ? `<b class="plc${r.n < 4 ? " p" + r.n : ""}">#${r.n}</b>` : "";
const tierTag = (t) => t ? `<span class="nw">${tierIcon(t)}${TIERS[t - 1]}</span>` : "";
// Pages such as imgur.com/abc hold a picture, but are not one
const isPic = (u) => /\.(png|jpe?g|gif|webp)(\?|$)/i.test(u) && !/\/\/(www\.)?(imgur|gyazo)\.com\//.test(u);
function runCard(run, q, sub, lines) {
  const pic = picture(q.img), im = pic && isPic(pic), no = '<p class="faint">The screenshot is no longer online.</p>';
  run.innerHTML = `${im ? `<a class="shot" href="${esc(pic)}" target="_blank" rel="noopener"><img src="${esc(pic)}" alt="Screenshot of this time" referrerpolicy="no-referrer"></a>` : ""}<div><h2>${pbTime(q.s)}</h2><p class="pb-d">${sub}</p>${lines}${im ? "" : shot(q.img) || no}</div>`;
  // Pictures that were removed come back as a tiny one that says so
  const i = $("img", run), gone = () => { i.closest("a").remove(); run.lastChild.insertAdjacentHTML("beforeend", no); };
  if (im) { i.onerror = gone; i.onload = () => { if (i.naturalWidth < 200) gone(); }; }
}
function pPbs(el, u, m, n) {
  fill(el, Promise.all([pbs(), api("/diarytimes", 60)]), ([all, times]) => {
    const me = link(u.displayName), L = pbSizes(all, times), B = pbBoards(all), best = ownBest(all, u), own = pbRuns(all, u.displayName), key = (x, s) => x.b + "|" + s, day2 = 1728e5;
    const rank = Object.fromEntries(L.flatMap((x) => x.sizes.map((s) => [key(x, s), pbPlace(B[key(x, s)], u.displayName)])));
    // It opens with the best place in the clan. A place among a handful of teams says little, so those come last
    const good = (r) => !r ? 9 : r.of < 5 ? 2 + r.n / 10 : (r.n - 1) / r.of;
    const tops = L.flatMap((x) => x.sizes.filter((s) => best[key(x, s)]).map((s) => ({ m: x.m, n: s, r: rank[key(x, s)] }))).sort((a, b) => good(a.r) - good(b.r) || (b.r?.of || 0) - (a.r?.of || 0));
    const st = { m: m === "all" || m === "game" || L.some((x) => x.m === m) ? m : tops[0]?.m || "all", n: m ? +n : tops[0]?.n, all: false };
    const have = tops.length, tot = sum(L, (x) => x.sizes.length), bossBest = (x) => tops.find((t) => t.m === x.m);
    el.innerHTML = `<select class="log-s" aria-label="Boss"><option value="all">All PBs, ${have} of ${tot}</option>${L.map((x) => `<option value="${x.m}">${esc(x.n)}${bossBest(x)?.r ? `, #${bossBest(x).r.n}` : ""}</option>`).join("")}<option value="game">Times in the game</option></select>
      <div class="log"><div class="log-l pb-l" role="group" aria-label="Bosses"><button data-m="all">All PBs<span>${have}/${tot}</span></button>${L.map((x) => { const t = bossBest(x); return `<button data-m="${x.m}" class="${t ? "" : "zero"}">${ico(bossIcon(x.m))}<em>${esc(x.n)}</em>${placeTag(t?.r)}</button>`; }).join("")}<button data-m="game">Times in the game</button></div><div class="pb-r"></div></div>`;
    const box = $(".pb-r", el);

    const table = () => {
      let k = 0;
      const body = L.map((x) => { const S = x.sizes.filter((s) => st.all || best[key(x, s)]); if (!S.length) return ""; k++; return S.map((s, i) => { const p = best[key(x, s)], t = p ? tierOf(times, x.b, s, p.s) : null, r = rank[key(x, s)]; return `<tr class="${k % 2 ? "alt" : ""}"><td class="bn">${i ? "" : `<div>${ico(bossIcon(x.m))}<span>${esc(x.n)}</span></div>`}</td><td class="nw">${size(s)}</td><td class="r t ${p ? "" : "none"}">${p ? `<a href="${me}/pbs/${x.m}/${s}">${pbTime(p.s)}</a>` : "-"}</td><td class="r n nw">${r ? `${placeTag(r)}<span class="hide-s mu"> of ${r.of}</span>` : ""}</td><td class="nw">${t ? `${tierIcon(t)}<span class="hide-s">${TIERS[t - 1]}</span>` : `<span class="none">${t === null ? "" : "-"}</span>`}</td><td class="hide-m">${p ? p.who.filter((w) => normName(w) !== normName(u.displayName)).map(who).join(", ") : ""}</td><td class="nw hide-m">${p ? pbDate(p.t) : ""}</td></tr>`; }).join(""); }).join("");
      box.innerHTML = `<div class="tools">${seg([["0", "Own PBs"], ["1", "All bosses"]], +st.all, "all", "Show")}<span class="faint">Best time for ${have} of ${tot} boss and team sizes</span></div>${body ? `<div class="scroll"><table class="pb pb-all"><thead><tr><th>Boss</th><th>Team</th><th class="r">Time</th><th class="r"><span class="hide-s">Clan rank</span><span class="show-s">Rank</span></th><th>Diary</th><th class="hide-m">With</th><th class="hide-m">Date</th></tr></thead><tbody>${body}</tbody></table></div>` : `<p class="note">${esc(u.displayName)} has no approved PBs yet. Submit one with /pbsubmission on Discord.</p>`}`;
    };

    const one = (x) => {
      const k = key(x, st.n), p = best[k], r = rank[k], R = own.filter((q) => q.b === x.b && q.n === st.n), first = B[k]?.[0], d = times.find((t) => t.name === x.b && +t.scale === st.n), g = d ? diaryGoals(d) : [], t = p && d ? tierOf(times, x.b, st.n, p.s) : 0, nx = g.findIndex((v, i) => i >= t && v != null);
      const goal = !d ? "" : nx < 0 ? '<p class="win">Every diary tier is done</p>' : `<p class="mu">Next diary tier: ${TIERS[nx]}, ${goalTime(g[nx])}${p ? `. That is ${pbTime(p.s - g[nx])} faster` : ""}</p>`;
      const record = first && `<p>The clan record is <b>${pbTime(first.s)}</b> by ${names(first.who)}.</p>`, chart = R.length > 1 && R.at(-1).t - R[0].t > day2;
      box.innerHTML = `${x.sizes.length > 1 ? `<div class="sizes" role="group" aria-label="Team size">${x.sizes.map((s) => { const q = best[key(x, s)], v = rank[key(x, s)]; return `<button data-n="${s}" aria-pressed="${s === st.n}"><span>${size(s)}${placeTag(v)}</span><b class="${q ? "" : "none"}">${q ? pbTime(q.s) : "No time yet"}</b></button>`; }).join("")}</div>` : ""}
        <div class="pb-2"><section class="panel pb-own">${bossM(x.m, 500, "boss")}<div><h2>${esc(x.n)}</h2><p class="mu">${size(st.n)}</p><p class="pb-t">${p ? pbTime(p.s) : "No time yet"}</p>${p ? `<p class="pb-d">${tierTag(t)}<span>${pbDate(p.t)}</span></p>` : ""}${goal}</div></section>
        <section class="panel"><h2>Clan rank</h2>${r ? `<p class="pb-t">${placeTag(r)}<small> of ${plural(r.of, st.n > 1 ? "team" : "member")}</small></p>${r.n === 1 ? `<p class="win">This is the clan record.</p>${B[k][1] ? `<p class="mu">${pbTime(B[k][1].s - r.p.s)} faster than the next ${st.n > 1 ? "team" : "member"}</p>` : ""}` : `<p>${pbTime(r.p.s - first.s)} behind the record</p>${record}`}${r.p.s > p.s ? `<p class="mu">With ${pbTime(r.p.s)}, because somebody from the PB team left the clan.</p>` : ""}` : `<p class="pb-t none">-</p>${p ? '<p class="mu">Somebody from this team left the clan, so this time is not in the hiscores. It still counts for the diary.</p>' : ""}${record || ""}`}
          ${first ? `<a href="#leaderboards/pbs/${x.m}/${st.n}">Open the hiscores</a>` : ""}</section></div>
        ${chart ? `<section class="panel"><div class="sec-h"><h2>PB over time</h2><span class="legend"><span><i class="lg pb"></i>PB</span><span><i class="lg"></i>Other submitted time</span></span></div><div class="chart"></div><p class="faint">Click a dot to see the team and the screenshot.</p></section>` : ""}
        ${p ? `<section class="run" aria-live="polite"></section>` : ""}
        ${R.length > 1 ? `<section><div class="sec-h"><h2>All submitted times</h2><span class="faint">${R.length}</span></div><div class="scroll"><table class="pb z"><thead><tr><th>Date</th><th class="r">Time</th><th class="r">Difference</th><th class="hide-s">With</th></tr></thead><tbody></tbody></table></div><button class="more" ${R.length > 8 ? "" : "hidden"}>Show all ${R.length} times</button></section>` : ""}`;
      if (!p) return;
      const show = (q) => {
        const w = mates(q, u), tq = d ? tierOf(times, x.b, st.n, q.s) : 0;
        runCard($(".run", box), q, `${tierTag(tq)}<span>${pbDate(q.t)}</span>`, `${w ? `<p>${cap1(w)}</p>` : ""}<p class="mu">${q.d == null ? "The first submitted time" : q.d < 0 ? `PB, ${pbTime(-q.d)} faster than before` : q.d ? `${pbTime(q.d)} slower than the PB at that time` : "The same time as the PB"}</p>`);
        $$("[data-run]", box).forEach((b) => b.setAttribute("aria-pressed", +b.dataset.run === q.id));
      };
      const now = R.find((q) => q.id === p.id) || R.at(-1), D = R.map((q) => ({ t: q.t, v: q.s, pb: q.pb, q })); let c = null, per = 8;
      const list = () => { const b = $("tbody", box); if (b) b.innerHTML = [...R].reverse().slice(0, per).map((q) => `<tr><td class="nw">${pbDate(q.t)}</td><td class="r t"><button class="link" data-run="${q.id}" aria-pressed="false">${pbTime(q.s)}</button></td><td class="r n nw ${q.pb ? "win" : "mu"}">${q.d == null ? "First" : q.d < 0 ? "-" + pbTime(-q.d) : q.d ? "+" + pbTime(q.d) : "Same"}</td><td class="hide-s">${mates(q, u).replace(/^with /, "")}</td></tr>`).join(""); };
      const pick = (q, go) => { show(q); c?.pick(D.find((e) => e.q === q)); if (go) $(".run", box).scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); };
      list(); pick(now);
      if (chart) c = lineChart($(".chart", box), { pts: D.filter((e) => e.pb), dots: D, now: D.find((e) => e.q === now), from: R[0].t - (Date.now() - R[0].t) * .02, to: Date.now(), fmt: pbTime, axis: goalTime, clock: true, step: true, on: (e) => pick(e.q, true), tips: (e) => `<b>${pbTime(e.v)}</b><span>${pbDate(e.t)}</span>${st.n > 1 ? `<span>${esc(e.q.who.join(", "))}</span>` : ""}`, say: `PB from ${pbTime(R[0].s)} to ${pbTime(p.s)}. Every time is in the table below.` });
      box.onclick = (e) => { const b = e.target.closest("[data-run], .more"); if (!b) return; if (b.dataset.run) return pick(R.find((q) => q.id === +b.dataset.run), true); per = R.length; list(); b.hidden = true; };
    };

    const go = () => {
      const x = L.find((y) => y.m === st.m); if (x && !x.sizes.includes(st.n)) st.n = bossBest(x)?.n ?? x.sizes[0];
      $$("[data-m]", el).forEach((b) => b.setAttribute("aria-pressed", b.dataset.m === st.m)); $(".log-s", el).value = st.m; box.onclick = null; box._n = (box._n || 0) + 1; // answers for the page before this one come too late
      history.replaceState(null, "", `${me}/pbs/${st.m}${x ? "/" + st.n : ""}`);
      x ? one(x) : st.m === "game" ? gameTimes(box, u) : table();
    };
    el.onclick = (e) => { const b = e.target.closest("button"), q = b?.dataset; if (!q) return; if (q.m) { st.m = q.m; st.n = null; } else if (q.n) st.n = +q.n; else if (q.all) st.all = q.all === "1"; else return; go(); if (q.n) $(`[data-n="${q.n}"]`, box)?.focus({ preventScroll: true }); if (q.all) $(`[data-all="${q.all}"]`, box)?.focus({ preventScroll: true }); };
    el.onchange = (e) => { if (e.target.matches(".log-s")) { st.m = e.target.value; st.n = null; go(); } };
    go();
  });
}
/* The best times the game itself keeps, from RuneProfile */
const gameName = (p) => { const k = p.label.replace(/^Personal Best/, "").replace(/[()]/g, "").trim(); return /corrupted/i.test(k) ? "Corrupted Gauntlet" : /phosani/i.test(k) ? "Phosani's Nightmare" : p.page + (k ? ", " + k.toLowerCase() : ""); };
const gameSize = (n) => /^\d$/.test(n) ? size(+n) : /^\d players$/.test(n) ? size(parseInt(n)) : /^[\d+-]+$/.test(n) ? n + " players" : n;
function gameTimes(el, u) {
  fill(el, accounts(u), (l) => {
    const n = (a) => (a.d.full.personalBests?.length || 0) + (a.d.full.personalBestTables?.length || 0) * 5, A = l.filter(n).sort((a, b) => n(b) - n(a)); let at = 0;
    if (!A.length) { el.innerHTML = l.length ? `<p class="note">RuneProfile has no times of ${esc(u.displayName)} yet.</p>` : `<p class="note">These times come from RuneProfile, and ${esc(u.displayName)} is not on it yet.</p>${u.rsns.length ? rpInvite(u.rsns, "How to show them here", "rp-pb") : ""}`; return; }
    const draw = () => {
      const f = A[at].d.full, P = f.personalBests || [], T = [...(f.personalBestTables || [])].sort((a, b) => pbInfo(a.page).i - pbInfo(b.page).i || a.page.localeCompare(b.page));
      el.innerHTML = `${A.length > 1 ? seg(A.map((a, i) => [i, iron(a.d.full.accountType?.name) + esc(a.rsn)]), at, "acc", "Account") : ""}<p class="note">The best times the game itself keeps, from RuneProfile. The team can be anybody, so there is no clan rank here.</p>
        ${T.length ? `<div class="gt">${T.map((t) => `<section class="panel"><h2>${ico(bossIcon(snake(t.page)))}${esc(t.page)}</h2><table class="pb"><thead><tr><th></th>${t.columns.map((c) => `<th class="r">${esc(c || "Time")}</th>`).join("")}</tr></thead><tbody>${t.rows.map((r) => `<tr><td class="nw">${esc(gameSize(r.label))}</td>${r.seconds.map((s) => `<td class="r t ${s ? "" : "none"}">${s ? pbTime(s) : "-"}</td>`).join("")}</tr>`).join("")}</tbody></table></section>`).join("")}</div>` : ""}
        ${P.length ? `<ul class="gl">${P.map((p) => `<li>${ico(bossIcon(snake(p.page)))}<span>${esc(gameName(p))}</span><b>${pbTime(p.seconds)}</b></li>`).join("")}</ul>` : ""}`;
    };
    el.onclick = (e) => { const b = e.target.closest("[data-acc]"); if (b) { at = +b.dataset.acc; draw(); $(`[data-acc="${at}"]`, el).focus({ preventScroll: true }); } };
    draw();
  });
}

/* The clan diary: a card per time, always in the same place, so two members are easy to compare */
const ownBest = (all, u) => Object.fromEntries(bestPbs(all, u.displayName).map((p) => [p.b + "|" + p.n, p]));
const inOrder = (times) => [...times].sort((a, b) => pbInfo(a.name).i - pbInfo(b.name).i || a.scale - b.scale);
const goalTime = (s) => pbTime(s).replace(".00", "");
// The people in a time, without the member whose page it is. Somebody who left the clan has no name in it any more
const mates = (p, u) => { const w = p.who.filter((n) => normName(n) !== normName(u.displayName)), gone = Math.max(0, p.n - p.who.length); return [w.length && "with " + names(w), gone && (w.length ? `and ${gone} who left the clan` : `with ${plural(gone, "member")} who left the clan`)].filter(Boolean).join(" "); };
function pDiary(el, u) {
  fill(el, Promise.all([pbs(), api("/diarytimes", 60)]), ([all, times]) => {
    const best = ownBest(all, u), T = inOrder(times), max = sum(T, (d) => TIER_POINTS[d.maxDifficulty - 1] || 0), masters = T.filter((d) => +d.maxDifficulty === 5).length;
    el.innerHTML = `<dl class="figs wide"><div><dt>Diary points</dt><dd>${u.diaryPoints || 0}<small> of ${max}</small></dd></div><div><dt>Master times</dt><dd>${u.masterDiaryPoints || 0}<small> of ${masters}</small></dd></div><div><dt>Diary tier</dt><dd>${esc(u.flavourText || "None yet")}</dd></div></dl>
    <ul class="dia">${T.map((d) => {
      const x = pbInfo(d.name), p = best[d.name + "|" + d.scale], g = diaryGoals(d), t = p ? tierOf(times, d.name, +d.scale, p.s) : 0, of = TIER_POINTS[d.maxDifficulty - 1] || 0, nx = g.findIndex((v, i) => i >= t && v != null), w = p ? mates(p, u) : "";
      return `<li class="${t >= d.maxDifficulty ? "full" : t ? "" : "zero"}"><div class="dia-h">${ico(bossIcon(x.m))}<h3>${esc(x.n)}<span>${size(+d.scale)}</span></h3><b>${t ? TIER_POINTS[t - 1] : 0}<small> of ${of}</small></b></div>
        <div class="dia-t">${p ? `<a href="${link(u.displayName)}/pbs/${x.m}/${d.scale}">${pbTime(p.s)}</a>` : '<span class="none">No time yet</span>'}${t ? `<span>${tierIcon(t)}${TIERS[t - 1]}</span>` : ""}</div>
        <p class="dia-w">${p ? `${w ? `<span>${cap1(w)}</span>` : `<span>${pbDate(p.t)}</span>`}${shot(p.img)}` : ""}</p>
        <ol>${g.map((v, i) => v == null ? "" : `<li class="${i < t ? "ok" : i === nx ? "next" : ""}"><i role="img" aria-label="${i < t ? "Done" : "Not done"}"></i><span>${tierIcon(i + 1)}${TIERS[i]}</span><em>${i === nx && p ? `${pbTime(p.s - v)} faster` : ""}</em><span class="g">${goalTime(v)}</span><b>+${i + 1}</b></li>`).join("")}</ol></li>`;
    }).join("")}<li class="dia-n"><h3>How it works</h3><p>Beat a time with a clan team and submit it with /pbsubmission on Discord. A faster tier also gives the points of the tiers under it.</p><a class="btn ghost" href="#diary">Rules and rewards</a></li></ul>`;
  });
}

/* Events: totals and awards over everything, then each event */
function pEvents(el, u) {
  fill(el, Promise.all([winners(), eventList().then((l) => Promise.all(l.filter((e) => e.end < Date.now()).map((e) => eventData(e.id).catch(() => null))))]), ([w, evs]) => {
    const keys = new Set([u.displayName, ...u.rsns].map(hofKey)), won = w.filter((x) => x.who.some((n) => keys.has(hofKey(n))));
    const played = evs.filter(Boolean).map((e) => { const p = e.players.find((x) => normName(x.name) === normName(u.displayName)), l = e.players.filter((x) => x.in || x === p); return p && { e, p, t: e.teams.find((x) => x.id === p.team), mvp: l.indexOf(p) + 1, of: l.length }; }).filter(Boolean);
    const A = eventAwards(u.displayName, played), top = [...played].sort((a, b) => a.mvp - b.mvp)[0], hrs = sum(played, (x) => x.p.ehb), fig = (t, v, s = "") => `<div><dt>${t}</dt><dd>${v}${s ? `<small> ${s}</small>` : ""}</dd></div>`;
    el.innerHTML = `${played.length ? `<dl class="figs wide six">${fig("Events won", won.length) + fig("Best MVP place", top.mvp, `of ${top.of}`) + fig("Tile points", dec(sum(played, (x) => x.p.pts))) + fig("Drops", sum(played, (x) => x.p.drops)) + fig("Hours bossed", hrs ? dec(hrs) : "-")}</dl>` : ""}
      ${A.length ? `<section><div class="sec-h"><h2>Awards</h2><span class="faint">From ${played.map((x) => esc(x.e.name)).join(" and ")}</span></div><ul class="fun aw">${A.map((a) => `<li>${a.who ? ava(a.who) : ico(a.icon)}<div><h3>${a.t}</h3><p>${a.who ? who(a.who) : esc(a.x)}</p><span>${esc(a.y)}</span></div></li>`).join("")}</ul></section>` : ""}
      ${played.map(({ e, p, t, mvp, of }) => `<section class="panel"><div class="sec-h"><h2>${esc(e.name)}</h2><a href="#event/${e.id}">Open event</a></div>
      <p>${esc(t.name)}, place ${e.teams.indexOf(t) + 1} of ${e.teams.length}</p>
      <dl class="figs wide">${fig("MVP place", mvp, `of ${of}`)}${fig("Tile points", dec(p.pts))}${fig("Drops", p.drops)}${fig("Hours bossed", p.ehb ? dec(p.ehb) : "-")}</dl>
      ${p.top.length ? `<ol class="bars">${p.top.map((b) => `<li><span class="b-n">${ico(bossIcon(b.m))}${esc(bossName(b.m))}</span><span class="track"><i style="width:${b.h / p.top[0].h * 100}%"></i></span><b>${dec(b.h)} h</b><span class="b-i faint">${num(b.kc)} KC</span></li>`).join("")}</ol>` : ""}</section>`).join("") || `<p class="note">${esc(u.displayName)} did not play in the events of 2026 that are on the new bingo site.</p>`}
      <section><div class="sec-h"><h2>Events won</h2><span class="faint">${won.length}</span></div>${won.length ? `<ul class="hof">${won.map((x) => `<li><b>${esc(x.team)}</b><span>${esc(x.n)}${x.d ? ", " + esc(x.d) : ""}</span></li>`).join("")}</ul>` : '<p class="note">No wins in the hall of fame under this name.</p>'}</section>`;
    avatars();
  });
}
function pActivity(el, u) {
  el.innerHTML = `<section><div class="sec-h"><h2>Points per month</h2></div><div id="a1"></div></section><section class="cols2"><div><div class="sec-h"><h2>Messages sent</h2></div><div id="a2"></div></div><div><div class="sec-h"><h2>Rank history</h2></div><div id="a3"></div></div></section>`;
  fill($("#a1"), points(), (all, x) => {
    const m = {}, now = new Date(), ks = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11 + i, 1)));
    for (const p of all) if (p.n === u.displayName) { const d = new Date(p.t), k = d.getUTCFullYear() + "-" + d.getUTCMonth(); m[k] = (m[k] || 0) + p.p; }
    const v = ks.map((d) => Math.max(0, m[d.getUTCFullYear() + "-" + d.getUTCMonth()] || 0)), mx = Math.max(...v, 1);
    x.innerHTML = `<div class="months" role="img" aria-label="Points per month: ${ks.map((d, i) => monthY.format(d) + " " + num(v[i])).join(", ")}">${ks.map((d, i) => `<div data-tip="${monthY.format(d)}: ${num(v[i])} points"><b>${num(v[i])}</b><i style="height:${v[i] / mx * 140}px"></i>${month.format(d).slice(0, 3)}</div>`).join("")}</div>`;
  }, "Loading all points. The first time takes a few seconds");
  fill($("#a2"), Promise.all([api("/discordmsgssent"), api("/discordmsgssentmonthly"), api("/discordmsgssentyearly")]), (l, x) => { x.innerHTML = `<dl class="figs">${["Last 7 days", "Last month", "Last year"].map((n, i) => `<div><dt>${n}</dt><dd>${num(l[i].find((r) => r.displayName === u.displayName)?.messageCount || 0)}</dd></div>`).join("")}</dl>`; });
  fill($("#a3"), rankLog(), (l, x) => { const r = rankSteps(l, u.displayName).reverse(); x.innerHTML = r.length ? `<ul class="hof">${r.slice(0, 15).map((c) => `<li><b>${rankIcon(c.to)}${esc(cap(c.to))}</b><span>from ${esc(cap(c.was))}, ${date(c.t)}</span></li>`).join("")}</ul>` : '<p class="note">No rank changes saved.</p>'; });
}

/* ---------- Diary ---------- */
function diaryPage() {
  main.innerHTML = head("Achievement diary", "Beat the times below with a clan team and earn clan points. Submit with /pbsubmission in #pb-submission on Discord.") + '<div class="wrap body"><div id="tab"></div></div>';
  fill($("#tab"), Promise.all([api("/diarytimes", 60), users()]), ([times, us], el) => {
    const T = [...times].sort((a, b) => pbInfo(a.name).i - pbInfo(b.name).i || a.scale - b.scale), max = sum(T, (d) => TIER_POINTS[d.maxDifficulty - 1] || 0), share = [0.07, 0.2, 0.4, 0.7, 1], pay = [125, 250, 500, 1000, 2000];
    const top = us.map((u) => ({ name: u.displayName, v: +u.diaryPoints || 0, m: +u.masterDiaryPoints || 0 })).filter((x) => x.v).sort((a, b) => b.v - a.v || b.m - a.m);
    el.innerHTML = `<section><div class="scroll"><table class="pb"><thead><tr><th>Boss</th><th>Team</th>${TIERS.map((t, i) => `<th class="r nw">${tierIcon(i + 1)}${t}</th>`).reverse().join("")}</tr></thead><tbody>${T.map((d, i) => { const x = pbInfo(d.name); return `<tr class="${i % 2 ? "" : "alt"}"><td class="nw bn">${ico(bossIcon(x.m))}${esc(x.n)}</td><td class="nw">${size(+d.scale)}</td>${diaryGoals(d).map((g) => `<td class="r t">${g == null ? '<span class="none">-</span>' : pbTime(g).replace(".00", "")}</td>`).reverse().join("")}</tr>`; }).join("")}</tbody></table></div></section>
    <section class="cols2"><div><div class="sec-h"><h2>Most diary points</h2><span class="faint">of ${max}</span></div>${barList(top.slice(0, 15), num, (r) => r.m ? ` <span class="faint">${plural(r.m, "master")}</span>` : "")}</div>
    <div><div class="sec-h"><h2>Rewards</h2></div><div class="scroll"><table><thead><tr><th>Task</th><th class="r">Points</th><th class="r">Tier needs</th><th class="r">Clan points</th></tr></thead><tbody>${TIERS.map((t, i) => `<tr><td class="nw">${tierIcon(i + 1)}${t}</td><td class="r n">+${i + 1}</td><td class="r n">${Math.round(max * share[i])} of ${max}</td><td class="r n">${num(pay[i])}</td></tr>`).join("")}</tbody></table></div>
    <div class="sec-h" style="margin-top:2rem"><h2>Rules</h2></div><ul class="rules"><li>A screenshot of the PB is needed. Older PBs don't count, except solo PBs.</li><li>Typing !pb in the game is not enough.</li><li>Teams must be Sanity members only.</li><li>The picture must show the boss KC and everyone in the team.</li><li>When a teammate leaves the clan, you keep the PB for the diary.</li><li>Trial members can claim the clan points once they are a member.</li></ul></div></section>`;
  });
}

/* ---------- Leaderboards ---------- */
/* Messages: a fixed period, or any dates. The dates are in the address, so the list can be shared. */
const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
function messageBoard(el, from, to) {
  const ok = (d) => /^20\d\d-\d\d-\d\d$/.test(d || "") && !isNaN(Date.parse(d)), today = isoDay(new Date()), now = new Date();
  const st = { k: ok(from) ? "own" : "discordmsgssent", from: ok(from) ? from : isoDay(new Date(now.getFullYear(), now.getMonth(), 1)), to: ok(to) ? to : ok(from) ? from : today };
  el.innerHTML = `<div class="tools">${seg([["discordmsgssent", "Last 7 days"], ["discordmsgssentmonthly", "Last month"], ["discordmsgssentyearly", "Last year"], ["own", "Choose dates"]], st.k, "v", "Period")}<form class="dates" hidden><label>From <input class="in" type="date" name="from" value="${st.from}" max="${today}"></label><label>To <input class="in" type="date" name="to" value="${st.to}" max="${today}"></label></form></div><p class="note" id="lb-n" hidden></p><div id="lb"></div>`;
  const form = $(".dates", el), note = $("#lb-n", el), box = $("#lb", el);
  const board = (l) => (x) => top100(l.map((r) => ({ name: r.displayName, v: +r.messageCount })), num, "Messages")(x);
  const go = () => {
    const own = st.k === "own"; form.hidden = !own; note.hidden = true;
    history.replaceState(null, "", "#leaderboards/messages" + (own ? `/${st.from}/${st.to}` : ""));
    if (!own) return fill(box, api("/" + st.k), (l, x) => board(l)(x));
    const [a, b] = [st.from, st.to].sort(), dayN = (d) => date(new Date(d + "T12:00:00"));
    fill(box, api(`/discordmsgs?from=${a}&to=${b}`, 5), (d, x) => {
      if (d.first) for (const i of $$("input", form)) i.min = d.first;
      note.hidden = false; note.textContent = `${num(sum(d.members, (r) => +r.messageCount))} messages ${a === b ? "on " + dayN(a) : `from ${dayN(a)} to ${dayN(b)}`}${d.first && a < d.first ? `. The first saved message is from ${dayN(d.first)}` : ""}`;
      if (d.members.length) board(d.members)(x); else x.innerHTML = '<p class="note">Nobody wrote anything on these dates.</p>';
    }, "Counting messages");
  };
  el.onclick = (e) => { const b = e.target.closest("[data-v]"); if (!b) return; st.k = b.dataset.v; $$("[data-v]", el).forEach((x) => x.setAttribute("aria-pressed", x === b)); go(); };
  // A date that is still being typed is left alone until it is a real one
  form.onchange = () => { const f = form.from.value, t = form.to.value; if (!ok(f) || !ok(t) || (f === st.from && t === st.to)) return; st.from = f; st.to = t; go(); };
  form.onsubmit = (e) => e.preventDefault();
  go();
}
/* Clan records: who holds them now, and how each one went down over time */
const stood = (d) => d == null ? "" : d < 1 ? "less than a day" : d < 60 ? plural(Math.floor(d), "day") : d < 730 ? plural(Math.floor(d / 30.44), "month") : dec(d / 365.25) + " years";
function records(el, m, n) {
  fill(el, Promise.all([pbs(), users()]), ([all]) => {
    const R = clanRecords(all), at = (r) => `#leaderboards/records/${r.m}/${r.size}`, one = R.find((r) => r.m === m && r.size === +n);
    if (one) return recordOver(el, one);
    const held = {}; for (const r of R) for (const w of r.now.who) (held[nameOf(w)] ??= []).push(r);
    const top = Object.entries(held).map(([name, l]) => ({ name, v: l.length, l })).sort((a, b) => b.v - a.v || Math.max(...b.l.map((r) => r.now.t)) - Math.max(...a.l.map((r) => r.now.t)));
    const old = R.filter((r) => r.now.days != null).sort((a, b) => b.now.days - a.now.days)[0], most = [...R].sort((a, b) => b.H.length - a.H.length)[0], order = [...R].sort((a, b) => a.i - b.i || a.size - b.size);
    const what = (r) => `<a href="${at(r)}">${esc(r.nm)}${r.size > 1 || order.filter((o) => o.b === r.b).length > 1 ? ", " + size(r.size).toLowerCase() : ""}</a>`;
    el.innerHTML = `<div class="rec-2"><section class="panel"><h2>Most records</h2>${barList(top.slice(0, 6))}</section>
        <section class="panel"><h2>Newest records</h2><ol class="rec-n">${R.slice(0, 5).map((r) => `<li>${ico(bossIcon(r.m))}<div><b>${what(r)}</b><span>${names(r.now.who)}</span></div><div class="r"><b>${pbTime(r.now.s)}</b><span>${ago(r.now.t)}</span></div></li>`).join("")}</ol></section></div>
      <ul class="rec-f"><li><span>Standing the longest</span><b>${what(old)}</b>${names(old.now.who)}, ${stood(old.now.days)}</li><li><span>Broken the most</span><b>${what(most)}</b>${plural(most.H.length - 1, "time")} since ${pbDate(most.H[0].t).replace(/^Before/, "before")}</li></ul>
      <div class="sec-h"><h2>All clan records</h2><span class="faint">Click a time to see how the record went down</span></div>
      <div class="scroll"><table class="pb pb-all rec"><thead><tr><th>Boss</th><th>Team</th><th class="r">Record</th><th>Held by</th><th class="hide-s">Since</th><th class="r hide-m">Ahead of 2nd</th><th class="r hide-m">Broken</th></tr></thead><tbody>${order.map((r, i) => { const first = order[i - 1]?.b !== r.b; return `<tr class="${first && i ? "sep" : ""}"><td class="bn">${first ? `<div>${ico(bossIcon(r.m))}<span>${esc(r.nm)}</span></div>` : ""}</td><td class="nw">${size(r.size)}</td><td class="r t"><a href="${at(r)}">${pbTime(r.now.s)}</a></td><td>${r.now.who.map(who).join(", ")}</td><td class="nw hide-s">${pbDate(r.now.t)}</td><td class="r n nw hide-m mu">${r.next ? pbTime(r.next.s - r.now.s) : ""}</td><td class="r n hide-m mu">${r.H.length > 1 ? num(r.H.length - 1) + "x" : ""}</td></tr>`; }).join("")}</tbody></table></div>
      <p class="faint">These are the times from the PB hiscores.</p>`;
  });
}
function recordOver(el, r) {
  const p = r.now, D = r.H.map((q) => ({ t: q.t, v: q.s, pb: true, q })), chart = r.H.length > 1 && r.H.at(-1).t - r.H[0].t > 1728e5; let c = null;
  el.innerHTML = `<div class="pb-r"><p class="rec-b"><a href="#leaderboards/records">All clan records</a></p>
    <div class="pb-2"><section class="panel pb-own">${bossM(r.m, 500, "boss")}<div><h2>${esc(r.nm)}</h2><p class="mu">${size(r.size)}</p><p class="pb-t">${pbTime(p.s)}</p><p>${names(p.who)}</p><p class="mu">${pbDate(p.t)}</p></div></section>
    <section class="panel"><h2>The record</h2>${r.H.length > 1 ? `<p>Broken ${plural(r.H.length - 1, "time")}. It went from ${pbTime(r.H[0].s)} to ${pbTime(p.s)}.</p>` : "<p>Nobody has beaten the first record yet.</p>"}${p.days != null ? `<p>Standing for ${stood(p.days)}.</p>` : ""}${r.next ? `<p class="mu">${pbTime(r.next.s - p.s)} faster than the next ${r.size > 1 ? "team" : "member"}, of ${num(r.of)}.</p>` : ""}<a href="#leaderboards/pbs/${r.m}/${r.size}">Open the hiscores</a></section></div>
    ${chart ? `<section class="panel"><h2>The record over time</h2><div class="chart"></div><p class="faint">Click a dot to see the team and the screenshot.</p></section>` : ""}
    <section class="run" aria-live="polite"></section>
    <section><div class="sec-h"><h2>All records</h2><span class="faint">${r.H.length}</span></div><div class="scroll"><table class="pb z"><thead><tr><th>Date</th><th class="r">Time</th><th class="r">Faster by</th><th>${r.size > 1 ? "Team" : "Member"}</th><th class="hide-s">Stood for</th></tr></thead><tbody>${[...r.H].reverse().map((q) => `<tr><td class="nw">${pbDate(q.t)}</td><td class="r t"><button class="link" data-run="${q.id}">${pbTime(q.s)}</button></td><td class="r n nw mu">${q.d ? pbTime(q.d) : "First"}</td><td>${q.who.map(who).join(", ")}</td><td class="nw mu hide-s">${q === p ? "Still stands" : stood(q.days)}</td></tr>`).join("")}</tbody></table></div></section></div>`;
  const pick = (q, go) => {
    runCard($(".run", el), q, `<span>${pbDate(q.t)}</span>`, `<p>${names(q.who)}</p><p class="mu">${q === p ? q.days == null ? "Still the record" : `The record, standing for ${stood(q.days)}` : q.days == null ? "The first record we know of" : `Stood for ${stood(q.days)}`}${q.d ? `. ${pbTime(q.d)} faster than the record before it` : ""}</p>`);
    $$("[data-run]", el).forEach((b) => b.setAttribute("aria-pressed", +b.dataset.run === q.id)); c?.pick(D.find((e) => e.q === q));
    if (go) $(".run", el).scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  pick(p);
  if (chart) c = lineChart($(".chart", el), { pts: D, dots: D, now: D.at(-1), from: D[0].t - (Date.now() - D[0].t) * .02, to: Date.now(), fmt: pbTime, axis: goalTime, clock: true, step: true, on: (e) => pick(e.q, true), tips: (e) => `<b>${pbTime(e.v)}</b><span>${pbDate(e.t)}</span><span>${esc(e.q.who.map(nameOf).join(", "))}</span>`, say: `The record went from ${pbTime(r.H[0].s)} to ${pbTime(p.s)}. Every record is in the table below.` });
  el.onclick = (e) => { const b = e.target.closest("[data-run]"); if (b) pick(r.H.find((q) => q.id === +b.dataset.run), true); };
}
const LB_TABS = [["pbs", "PB hiscores"], ["records", "Records"], ["ehb", "EHB and kills"], ["points", "Points"], ["log", "Collection log"], ["messages", "Messages"], ["wins", "Event wins"]];
const top100 = (l, fmt, unit, extra) => (el) => grid(el, { rows: l, find: (r) => r.name, per: 25, unit: "member", cols: [{ h: "#", v: (r) => l.indexOf(r) + 1, c: "faint" }, { h: "Member", v: (r) => ava(r.name) + who(r.name) }, { h: unit, v: (r) => fmt(r.v), c: "r n" }, ...(extra || [])] });
function leaderboards(tab = "pbs", from, to) {
  main.innerHTML = head("Leaderboards") + `<div class="wrap body">${tabs(LB_TABS, tab, "#leaderboards")}<div id="tab"></div></div>`;
  const el = $("#tab");
  const pick = (opts, load) => { el.innerHTML = `<div class="tools">${opts}</div><div id="lb"></div>`; const go = () => load($("#lb"), $$("select, [aria-pressed=true]", el).map((x) => x.value || x.dataset.v)); el.onchange = go; el.onclick = (e) => { const b = e.target.closest("[data-v]"); if (b) { $$("[data-v]", el).forEach((x) => x.setAttribute("aria-pressed", x === b)); go(); } }; go(); };
  if (tab === "ehb") {
    const now = new Date(), ms = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)));
    pick(`<select aria-label="Month">${ms.map((d) => `<option value="${d.getUTCFullYear()}-${d.getUTCMonth()}">${monthY.format(d)}</option>`).join("")}</select><select aria-label="Boss"><option value="ehb">EHB, all bosses</option>${Object.keys(BOSS_ART).map((m) => [m, bossName(m)]).sort((a, b) => a[1].localeCompare(b[1])).map(([m, n]) => `<option value="${m}">${esc(n)} kills</option>`).join("")}</select>`, (x, [mo, metric]) => { const [y, m] = mo.split("-").map(Number); fill(x, gained(metric, y, m), (l) => { top100(l, metric === "ehb" ? dec : num, metric === "ehb" ? "EHB" : "Kills")(x); }); });
  } else if (tab === "points") pick(seg([["points_current_month_to_today", "This month"], ["points_last_month", "Last month"], ["points_past_3_months", "3 months"], ["points", "All time"]], "points_current_month_to_today", "v", "Period"), (x, [k]) => fill(x, users(), (l) => { top100(l.map((u) => ({ name: u.displayName, v: +u[k] || 0 })).filter((r) => r.v).sort((a, b) => b.v - a.v), num, "Points")(x); }));
  else if (tab === "messages") messageBoard(el, from, to);
  else if (tab === "records") records(el, from, to);
  else if (tab === "log") fill(el, Promise.all([wom(`/groups/${GROUP}/hiscores?metric=collections_logged&limit=100`), users()]), ([l]) => { const m = {}; for (const r of l) { const n = nameOf(r.player.displayName), v = r.data.score ?? r.data.value ?? 0; if (v > (m[n]?.v || 0)) m[n] = { name: n, v }; } top100(Object.values(m).sort((a, b) => b.v - a.v), num, "Slots filled", [{ h: "", v: (r) => userOf(r.name) ? `<a href="${link(r.name)}/log">Open log</a>` : "", c: "r nw" }])(el); });
  else if (tab === "wins") fill(el, winners(), (w) => { const l = winTally(w); top100(l, num, "Wins", [{ h: "Events", v: (r) => esc(r.wins.map((x) => `${x.n}${x.d ? " " + x.d : ""}`).join(", ")), c: "mu hide-s" }])(el); });
  else fill(el, Promise.all([pbs(), api("/diarytimes", 60).catch(() => [])]), ([all, times]) => {
    const L = pbSizes(all.filter((p) => p.ok), []), B = pbBoards(all); let b = Math.max(0, L.findIndex((x) => x.m === from)), s = +to;
    const draw = () => {
      const x = L[b]; if (!x.sizes.includes(s)) s = x.sizes[0];
      const R = B[x.b + "|" + s]; history.replaceState(null, "", `#leaderboards/pbs/${x.m}/${s}`);
      const [sb, sf] = scene("dawn", b + 2, 1240, 420, 0.4), top = R.slice(0, 3), inDiary = times.some((d) => d.name === x.b && +d.scale === s);
      const step = (p, i) => `<li class="p${i + 1}"><div class="pod-n"><div class="hs-a">${p.who.map(ava).join("")}</div><b>${p.who.map(who).join(", ")}</b></div><div class="pod-b"><strong>${pbTime(p.s)}</strong><span>${["1st", "2nd", "3rd"][i]}</span></div></li>`;
      el.innerHTML = `<div class="tools"><select aria-label="Boss">${L.map((y, i) => `<option value="${i}" ${i === b ? "selected" : ""}>${esc(y.n)}</option>`).join("")}</select>${seg(x.sizes.map((n) => [n, size(n)]), s, "n", "Team size")}</div>
        <section class="hs-top">${sb}${bossM(x.m, 600, "boss")}${sf}<div class="hs-in"><div class="hs-t"><h2>${esc(x.n)}</h2><p>${size(s)}, ${plural(R.length, s === 1 ? "member" : "team")}</p></div><ol class="podium">${[1, 0, 2].filter((i) => top[i]).map((i) => step(top[i], i)).join("")}</ol></div></section><div></div>`;
      grid(el.lastChild, { rows: R, find: (p) => p.who.join(" "), per: 25, unit: s === 1 ? "member" : "team", cls: "pb hs", cols: [
        { h: "#", v: (p) => { const i = R.indexOf(p) + 1; return `<b class="pl${i < 4 ? " p" + i : ""}">${i}</b>`; } },
        { h: s === 1 ? "Member" : "Team", v: (p) => p.who.map((n) => `<span class="m">${ava(n)}${who(n)}</span>`).join("") },
        { h: "Time", v: (p) => pbTime(p.s), c: "r t" }, { h: "Behind 1st", v: (p) => p.s > R[0].s ? "+" + pbTime(p.s - R[0].s) : "", c: "r n mu nw hide-s" },
        ...(inDiary ? [{ h: "Diary", v: (p) => { const k = tierOf(times, x.b, s, p.s); return k ? tierIcon(k) + `<span class="hide-s">${TIERS[k - 1]}</span>` : ""; }, c: "nw" }] : []),
        { h: "Date", v: (p) => date(p.t), c: "nw hide-s" }, { h: "Proof", v: (p) => shot(p.img), c: "nw" }] });
    };
    el.onchange = (e) => { if (e.target.matches("select")) { b = +e.target.value; draw(); } };
    el.onclick = (e) => { const q = e.target.closest("[data-n]"); if (q) { s = +q.dataset.n; draw(); } };
    draw();
  });
}

/* ---------- Clan ---------- */
const CL_TABS = [["ranks", "Ranks"], ["staff", "Staff"], ["drops", "Drop log"], ["pbs", "PB log"], ["points", "Points log"], ["changes", "Rank changes"], ["audit", "Audit log"], ["checklist", "Checklist"], ["compare", "Compare"]];
function clan(tab = "ranks", a, b) {
  main.innerHTML = head("Clan") + `<div class="wrap body">${tabs(CL_TABS, tab, "#clan")}<div id="tab"></div></div>`;
  (CL_DRAW[tab] || CL_DRAW.ranks)($("#tab"), a, b);
}
const CL_DRAW = {
  ranks: (el) => fill(el, Promise.all([api("/ranks", 60), users()]), ([r, us]) => { el.innerHTML = `<div class="scroll"><table><thead><tr><th>Rank</th><th class="r">Points</th><th>Also needed</th><th class="r">Members</th></tr></thead><tbody>${rows(r).filter((x) => x.id > 0).map((x) => `<tr><td class="nw">${rankIcon(x.name)}<b>${esc(cap(x.name))}</b></td><td class="r n">${num(+x.pointRequirement || 0)}</td><td>${[x.diaryPointRequirement ? x.diaryPointRequirement + " diary points" : "", x.masterDiaryRequirement ? plural(x.masterDiaryRequirement, "master diary").replace("diarys", "diaries") : ""].filter(Boolean).join(" or ")}</td><td class="r n">${us.filter((u) => +u.rankId === +x.id).length}</td></tr>`).join("")}</tbody></table></div>`; }),
  staff: (el) => fill(el, Promise.all([api("/miscroles"), api("/approveddrops", 60), api("/approvedpbs", 60)]), ([m, d, p]) => {
    const N = { leader: "Leader", motm: "Member of the month", moty: "Member of the year" }, l = (x) => { const o = {}; for (const r of x) (o[r.displayName] ??= { name: r.displayName, v: 0 }).v += +r["count(*)"] || 0; return Object.values(o).filter((r) => r.v).sort((q, w) => w.v - q.v); };
    el.innerHTML = `<ul class="teams">${m.map((r) => `<li><div class="motm-in">${ava(r.displayName)}<div><span class="mu">${esc(N[r.roleName] || cap(r.roleName))}</span><h3>${who(r.displayName)}</h3></div></div></li>`).join("")}</ul><section class="cols2" style="margin-top:2.4rem"><div><div class="sec-h"><h2>Drops reviewed</h2><span class="faint">Last 12 months</span></div>${barList(l(d))}</div><div><div class="sec-h"><h2>PBs reviewed</h2><span class="faint">Last 12 months</span></div>${barList(l(p))}</div></section>`; avatars();
  }),
  drops: (el) => fill(el, drops(), (all) => {
    let f = "all"; const FL = { all: ["All", () => 1], ok: ["Approved", (d) => d.st === "APPROVED"], wait: ["Waiting", (d) => d.st === "SUBMITTED"], no: ["Denied", (d) => d.st === "DENIED"], bingo: ["Bingo", (d) => d.b === 1] };
    const draw = () => { grid(el, { rows: all.filter(FL[f][1]), find: (d) => [d.notes, d.by, ...d.who, d.id].join(" "), per: 30, unit: "drop", tools: seg(Object.entries(FL).map(([k, [n]]) => [k, n]), f, "f", "Status"), cols: [{ h: "Item", v: (d) => ico(itemId(d.notes)) + esc(d.notes) }, { h: "Value", v: (d) => d.v ? gp(d.v * 1e6) : "", s: (d) => d.v, c: "r n" }, { h: "Members", v: (d) => (d.who.length ? d.who : [d.by]).map(who).join(", ") }, { h: "Date", v: (d) => date(d.t), s: (d) => d.t, c: "nw" }, { h: "Status", v: (d) => esc(cap(d.st)), c: "hide-s" }, { h: "Reviewed by", v: (d) => d.rv ? who(d.rv) : "", c: "hide-s" }, { h: "Proof", v: (d) => proof(d).replace('<span class="wait">Waiting for review</span>', "") }] }); };
    el.onclick = (e) => { const b = e.target.closest("[data-f]"); if (b) { f = b.dataset.f; draw(); } }; draw();
  }, BIG),
  pbs: (el) => fill(el, pbs(), (all) => grid(el, { rows: all, find: (p) => [pbInfo(p.b).n, size(p.n), ...p.who].join(" "), per: 30, unit: "PB", cls: "pb z", cols: [{ h: "Boss", v: (p) => ico(bossIcon(pbInfo(p.b).m)) + esc(pbInfo(p.b).n), s: (p) => pbInfo(p.b).n }, { h: "Team", v: (p) => size(p.n), s: (p) => p.n, c: "nw" }, { h: "Time", v: (p) => pbTime(p.s), s: (p) => p.s, c: "r t" }, { h: "Members", v: (p) => p.who.map(who).join(", ") }, { h: "Date", v: (p) => date(p.t), s: (p) => p.t, c: "nw hide-s" }, { h: "Proof", v: (p) => shot(p.img) }] })),
  points: (el) => fill(el, points(), (all) => grid(el, { rows: all, find: (p) => p.n + " " + p.note, per: 30, unit: "row", cols: [{ h: "Member", v: (p) => who(p.n) }, { h: "Points", v: (p) => num(p.p), s: (p) => p.p, c: "r n" }, { h: "For", v: (p) => esc(p.note) }, { h: "Date", v: (p) => date(p.t), s: (p) => p.t, c: "nw" }, { h: "Drop", v: (p) => { if (SOURCES) return pointProof(p); NEED[p.id] = p; return `<span data-pt="${p.id}"></span>`; }, c: "nw hide-s" }] }), "Loading all points. The first time takes a few seconds"),
  changes: (el) => fill(el, rankLog(), (l) => grid(el, { rows: l, find: (r) => [r.n, r.was, r.to].join(" "), per: 30, unit: "change", cols: [{ h: "Member", v: (r) => who(r.n) }, { h: "From", v: (r) => rankIcon(r.was) + esc(cap(r.was)), c: "nw" }, { h: "To", v: (r) => rankIcon(r.to) + esc(cap(r.to)), c: "nw" }, { h: "Date", v: (r) => dayT.format(r.t) + " " + new Date(r.t).getFullYear(), s: (r) => r.t, c: "nw" }] })),
  audit: (el) => fill(el, api("/auditlog/optimized?per_page=500"), (x) => grid(el, { rows: x.data, find: (r) => [r.displayName, r.affectedUserNames, r.name, r.actionNote].join(" "), per: 30, unit: "action", tools: `<span class="mu">The newest 500 of ${num(x.pagination.total)}</span>`, cols: [{ h: "Date", v: (r) => dayT.format(Date.parse(r.actionDate)), c: "nw" }, { h: "By", v: (r) => r.displayName ? who(r.displayName) : "" }, { h: "Action", v: (r) => esc(cap((r.name || "").replace(/_/g, " "))), c: "nw" }, { h: "Members", v: (r) => list(r.affectedUserNames).map(who).join(", ") }, { h: "Note", v: (r) => esc(r.actionNote), c: "hide-s" }] })),
  checklist: (el) => fill(el, api("/checklists", 60), (x) => {
    const L = rows(x), MARK = [["na", "N/A"], ["good", "✅"], ["bad", "❌"]]; let c = null, st = {};
    el.innerHTML = `<div class="tools"><select aria-label="Checklist">${L.map((l) => `<option value="${l.id}">${esc(l.name)}</option>`).join("")}</select><input class="in" id="ck-n" placeholder="Player name" aria-label="Player name"></div><textarea class="in" id="ck-t" placeholder="General notes" aria-label="General notes"></textarea><div id="ck" style="margin-block:1rem"></div><div class="sec-h"><h2>Text for Discord</h2><button class="btn" id="ck-c">Copy</button></div><pre id="ck-o"></pre>`;
    const text = () => { const o = [], n = $("#ck-n").value.trim(), t = $("#ck-t").value.trim(); if (n) o.push(`__**${n}**__`, ""); if (t) o.push(...t.split("\n").map((s) => s.trim())); (c?.data?.bosses || []).forEach((b, i) => { if (o.length && o.at(-1) !== "") o.push(""); o.push(`__**${b.name}**__`); (b.sections || []).forEach((s, j) => o.push(`-# ${s}, ${MARK.find((m) => m[0] === (st[i + "-" + j] || "na"))[1]}`)); }); $("#ck-o").textContent = o.join("\n"); };
    const draw = () => { $("#ck").innerHTML = `<ul class="chk">${(c?.data?.bosses || []).map((b, i) => `<li><h3>${esc(b.name)}</h3>${(b.sections || []).map((s, j) => `<div><span>${esc(s)}</span>${seg(MARK, st[i + "-" + j] || "na", `k="${i}-${j}" data-m`, s.replace(/"/g, ""))}</div>`).join("")}</li>`).join("")}</ul>`; text(); };
    const load = () => fill($("#ck"), api("/checklists/" + $("select", el).value, 60), (d) => { c = d; st = {}; draw(); });
    $("select", el).onchange = load; el.oninput = (e) => { if (e.target.matches(".in")) text(); };
    el.onclick = (e) => { const b = e.target.closest("[data-k]"); if (b) { st[b.dataset.k] = b.dataset.m; draw(); } else if (e.target.id === "ck-c") navigator.clipboard.writeText($("#ck-o").textContent).then(() => { e.target.textContent = "Copied"; setTimeout(() => { e.target.textContent = "Copy"; }, 1500); }); };
    if (L.length) load();
  }),
  compare: (el, a, b) => fill(el, Promise.all([users(), pbs()]), ([us, all]) => {
    const S = [...us].sort((x, y) => x.displayName.localeCompare(y.displayName)), pick = (v, l) => `<select aria-label="${l}"><option value="">Choose a member</option>${S.map((u) => `<option ${normName(u.displayName) === normName(v) ? "selected" : ""}>${esc(u.displayName)}</option>`).join("")}</select>`;
    el.innerHTML = `<div class="tools">${pick(a, "First member")}${pick(b, "Second member")}</div><div id="cmp"></div>`;
    const go = () => {
      const [x, y] = $$("select", el).map((s) => userOf(s.value)), box = $("#cmp"); if (!x || !y) { box.innerHTML = '<p class="note">Choose two members to see their numbers side by side.</p>'; return; }
      history.replaceState(null, "", `#clan/compare/${enc(x.displayName)}/${enc(y.displayName)}`);
      const A = Object.fromEntries(bestPbs(all, x.displayName).map((p) => [p.b + "|" + p.n, p])), B = Object.fromEntries(bestPbs(all, y.displayName).map((p) => [p.b + "|" + p.n, p]));
      const line = (n, p, q, low, f = num) => { const w = p == null || q == null || p === q ? 0 : (p < q) === low ? 1 : 2; return `<tr><td class="nw">${n}</td><td class="r t ${w === 1 ? "win" : ""}">${p == null ? "-" : f(p)}</td><td class="r t ${w === 2 ? "win" : ""}">${q == null ? "-" : f(q)}</td></tr>`; };
      box.innerHTML = `<div class="scroll"><table><thead><tr><th></th><th class="r">${who(x.displayName)}</th><th class="r">${who(y.displayName)}</th></tr></thead><tbody>${line("Points", +x.points, +y.points)}${line("Diary points", +x.diaryPoints || 0, +y.diaryPoints || 0)}${pbSizes(all, []).flatMap((g) => g.sizes.map((s) => [g, s, A[g.b + "|" + s], B[g.b + "|" + s]])).filter((r) => r[2] || r[3]).map(([g, s, p, q]) => line(`${esc(g.n)}, ${size(s)}`, p?.s, q?.s, true, pbTime)).join("")}</tbody></table></div>`;
    };
    el.onchange = go; go();
  }),
};

/* ---------- Header, tips, routes ---------- */
function showTip(html, e) { tip.innerHTML = html; tip.hidden = false; const r = tip.getBoundingClientRect(); tip.style.left = Math.max(8, Math.min(innerWidth - r.width - 8, e.clientX + 14)) + "px"; tip.style.top = Math.max(8, e.clientY - r.height - 12) + "px"; }
document.addEventListener("pointermove", (e) => { const t = e.target.closest?.("[data-tip]"); if (t) showTip(esc(t.dataset.tip), e); else if (!e.target.closest?.(".chart")) tip.hidden = true; });
document.addEventListener("pointerdown", (e) => { if (e.target.closest(".chart")) return; tip.hidden = true; for (const x of document.querySelectorAll(".chart .cross, .chart .hot")) x.setAttribute("hidden", ""); });
document.addEventListener("focusin", (e) => { const t = e.target.closest("[data-tip]"); if (t) { const r = t.getBoundingClientRect(); showTip(esc(t.dataset.tip), { clientX: r.left, clientY: r.top }); } });
const nav = $("#nav"), burger = $(".burger"), sub = $(".sub"), subB = $("button", sub), find = $("#find"), flist = $(".find-list");
const shut = () => { sub.classList.remove("open"); subB.setAttribute("aria-expanded", false); flist.hidden = true; tip.hidden = true; };
burger.onclick = () => burger.setAttribute("aria-expanded", nav.classList.toggle("open"));
subB.onclick = () => subB.setAttribute("aria-expanded", sub.classList.toggle("open"));
document.addEventListener("click", (e) => { if (!sub.contains(e.target)) { sub.classList.remove("open"); subB.setAttribute("aria-expanded", false); } if (!e.target.closest(".find")) flist.hidden = true; });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") { shut(); $(".rp-more :focus, .how :focus")?.blur(); } });
// On a member's page the search keeps the tab and the boss you are looking at, so members are easy to compare
const sameTab = () => { const h = location.hash.split("/"); return h[0] === "#player" ? h.slice(2).map((x) => "/" + x).join("") : ""; };
find.oninput = find.onfocus = () => { const q = find.value.toLowerCase().trim(), s = (u) => [u.displayName, ...u.rsns].map((n) => n.toLowerCase()), h = USERS.filter((u) => s(u).some((n) => n.includes(q))).sort((a, b) => s(b).some((n) => n.startsWith(q)) - s(a).some((n) => n.startsWith(q)) || b.points - a.points).slice(0, 8); flist.hidden = !q; flist.innerHTML = h.map((u) => `<a href="${link(u.displayName)}${esc(sameTab())}">${esc(u.displayName)}<span>${esc(cap(u.rank_name))}</span></a>`).join("") || "<p>Nobody found.</p>"; };
find.onkeydown = (e) => { if (e.key === "Enter") { const a = $("a", flist); if (a) { location.hash = a.getAttribute("href"); find.blur(); } } };

const PAGES = { home, events: eventsPage, event: eventPage, members: membersPage, player, diary: diaryPage, leaderboards, clan, ...(hasWrapped && { wrapped }) };
const TITLES = { events: "Events", event: "Event", members: "Members", diary: "Diary", leaderboards: "Leaderboards", clan: "Clan" };
const showTab = () => { const t = $(".tabs"), c = t && $("[aria-current]", t); if (c) t.scrollLeft = c.offsetLeft - t.offsetLeft - 24; };
// Addresses of the old site. They are in Discord posts, the bot and people's bookmarks.
const OLD = { users: "members", userprofile: "members", collectionlog: "leaderboards/log", pbhiscores: "leaderboards/pbs", halloffame: "leaderboards/wins", ranks: "clan/ranks", drops: "clan/drops", personalbests: "clan/pbs", points: "clan/points", "approved-stats": "clan/staff", auditlog: "clan/audit", discordchecklist: "clan/checklist", compare: "clan/compare", other: "clan/ranks" };
async function route() {
  const [old, query] = location.hash.slice(1).split("?"), user = new URLSearchParams(query).get("user");
  if (OLD[old]) return location.replace("#" + (user && old === "userprofile" ? "player/" + enc(user) : user && old === "collectionlog" ? `player/${enc(user)}/log` : OLD[old]));
  const P = (location.hash.slice(1) || "home").split("/").map((x) => { try { return decodeURIComponent(x); } catch { return x; } }), a = PAGES[P[0]] ? P[0] : "home", key = a + (a === "player" || a === "event" ? P[1] : "");
  shut(); find.value = ""; nav.classList.remove("open"); burger.setAttribute("aria-expanded", false);
  $$("[data-nav]").forEach((n) => n.toggleAttribute("aria-current", n.dataset.nav === ({ event: "events", player: "members" }[a] || a)));
  document.title = (TITLES[a] ? TITLES[a] + ", " : "") + "Sanity";
  // From one member to the next: when you were at the tabs, you stay at the tabs
  const tb = $(".tabs"), stay = a === "player" && route.last !== key && main.dataset.on?.[0] === "p" && tb && tb.getBoundingClientRect().top < 90;
  if (route.last !== key) { if (!stay) scrollTo(0, 0); if (!key.startsWith("player") && !key.startsWith("event") || !main.dataset.on) delete main.dataset.on; }
  if (a !== "player" && a !== "event") delete main.dataset.on;
  route.last = key;
  // Names are needed to turn members into links. Without them the pages still work.
  if (!USERS.length) { main.innerHTML = '<div class="wrap body"><p class="load">Loading</p></div>'; const h = location.hash; await users().catch((e) => console.warn(e)); if (location.hash !== h) return; }
  PAGES[a](...P.slice(1).map((x) => x || undefined)); showTab();
  if (stay) $(".tabs")?.scrollIntoView();
  dispatchEvent(new Event("page"));
}
// The bingo site opens the bingo you looked at last. While one is live, the menu goes to that one.
eventList().then((l) => { const now = Date.now(), e = l.find((x) => x.start <= now && x.end > now); if (e) $("#nav-bingo").href = bingo("", e.id); }).catch(() => {});
["page", "resize"].forEach((x) => addEventListener(x, fit)); document.fonts.addEventListener("loadingdone", fit);
addEventListener("hashchange", route);
route();
