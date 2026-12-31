"use strict";
/* Wrapped: the year of a member in slides, and the year of the clan.
   #wrapped shows the clan, #wrapped/2026/Name the member, #wrapped/2026/Name/4 one slide.
   The numbers come in one answer from the clan's own server (/api/wrapped), which collects the ones from WiseOldMan
   beforehand. Without that answer they are worked out from what the other pages use too. From the voice channels
   only the hours are known here, never who was there together. */
const WRAP_YEAR = 2026, WRAP_FIRST = 2026; // the last and the first year with a Wrapped
const wrapLink = (n, y = WRAP_YEAR) => `#wrapped/${y}/${enc(nameOf(n))}`;
const yearRange = (y) => `startDate=${y}-01-01T00:00:00.000Z&endDate=${y + 1}-01-01T00:00:00.000Z`;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
// Diary carries, PBs, shares of a drop and tests are in the drop log too, but they are not drops
const realDrop = (d) => !/diary|\bpb\b|%|^\s*test\b/i.test(d.notes);
const dropName = (d) => d.notes.replace(/\s*\(.*\)$/, "");

/* ---------- The numbers ---------- */
// A log back to moment a. Only the newest rows, which is a lot quicker, unless the browser has the whole log or needs more
const wrapLog = async (all, key, path, shrink, n, a) => {
  if (mem.has(key) || await DB.get(key)) return all();
  const l = await cached(key + n, 10, async () => rows(await json(`${API}${path}?per_page=${n}`, 90)).map(shrink));
  return l.length < n || l.at(-1).t < a ? l : all();
};
// The name of an account as WiseOldMan has it
const womKey = (n) => normName(n).replace(/-/g, " ");
// The answer of the clan's own server, or null
const wrapSaved = (y) => api(`/wrapped/${y}`, 10).catch(() => null);
// What everybody did in a year: { list: { ehb, log, messages, ... }, each { name: number } }. Null when a source gives no answer
const WRAPS = {};
function wrapClan(y) {
  const old = WRAPS[y]; if (old && Date.now() - old.t < 6e5) return old.p;
  const p = (async () => {
    const [S] = await Promise.all([wrapSaved(y), users()]), A = S?.accounts || {};
    const a = Date.UTC(y, 0, 1), b = Date.UTC(y + 1, 0, 1), last = Date.now() >= b ? 11 : new Date().getUTCMonth(), inY = (x) => x.t >= a && x.t < b;
    const group = (metric) => wom(`/groups/${GROUP}/gained?metric=${metric}&${yearRange(y)}&limit=50`).catch(() => null);
    const [act, ehb, log, D, P, pt, evs] = await Promise.all([
      ...S ? [null, null, null, S.drops.map(([Id, submitter, member_names, notes, value, status_name, t]) => ({ ...smallDrop({ Id, submitter, member_names, notes, value, status_name }), t: t * 1000 })),
        S.pbs.map(([id, b, n, time, who, t, st]) => ({ id, b, n: +n || 1, s: secs(time), who: list(who), img: "", t: t == null ? NaN : t * 1000, ok: st === 2 })), []] : [Promise.all(Array.from({ length: last + 1 }, (_, i) => api(`/monthactivity?month=${y}-${String(i + 1).padStart(2, "0")}`, i < last ? 720 : 10))).catch(() => null),
      group("ehb"), group("collections_logged"), wrapLog(drops, "drops", "/drops", smallDrop, 8000, a), pbs(), wrapLog(points, "points", "/points", smallPoint, 15000, a)],
      eventList().then((l) => Promise.all(l.filter((e) => e.start >= a && e.start < b && e.end < Date.now()).map((e) => eventData(e.id).catch(() => null)))).catch(() => []),
    ]);
    const L = {}, add = (k, n, v) => { const u = userOf(n); if (u && v > 0) { const o = L[k] ??= {}; o[u.displayName] = (o[u.displayName] || 0) + v; } }, per = { messages: {}, voice: {} };
    for (const r of new Map((ehb || []).map((r) => [r.player.id, r])).values()) add("ehb", r.player.displayName, r.data.gained);
    // Without a number at the start of the year, everything in the log would count as new
    for (const r of new Map((log || []).map((r) => [r.player.id, r])).values()) if (r.data.start >= 0) add("log", r.player.displayName, r.data.gained);
    (act || []).forEach((m, i) => { for (const x of m.members) for (const [k, v] of [["messages", x.messages], ["voice", x.voiceHours]]) { add(k, x.displayName, v); (per[k][x.displayName] ??= Array(12).fill(0))[i] = v; } });
    if (S) {
      const W = {}; for (const n in NAMES) W[womKey(n)] ??= NAMES[n].displayName;
      // All accounts of a member, or what they have in the WiseOldMan group when that is more: those lists are newer
      const group = {}; for (const n in S.ehb) group[W[n]] = (group[W[n]] || 0) + S.ehb[n];
      for (const u of USERS) add("ehb", u.displayName, Math.max(sum(u.rsns, (n) => A[womKey(n)]?.h || 0), group[u.displayName] || 0));
      for (const n in S.log) add("log", W[n], S.log[n]);
      for (const n in S.points) add("points", n, S.points[n]);
      for (const k in per) for (const n in S[k]) { per[k][n] = S[k][n]; add(k, n, sum(S[k][n], (v) => v)); }
    }
    const dy = D.filter((d) => d.st === "APPROVED" && inY(d) && realDrop(d)), py = P.filter(inY), rec = clanRecords(P).flatMap((r) => r.H.slice(1).filter(inY).map((q) => ({ r, q })));
    for (const d of dy) for (const w of new Set(d.who.map(nameOf))) { add("drops", w, 1); add("loot", w, d.v); if (d.who.filter((x) => userOf(x)).length > 1) add("clan", w, 1); }
    for (const u of USERS) { const r = pbRuns(P, u.displayName).filter((x) => x.pb && inY(x)); if (r.length) add("pbs", u.displayName, r.length); }
    for (const x of pt.filter(inY)) add("points", x.n, x.p);
    const E = evs.filter(Boolean); for (const e of E) for (const p of e.players) add("events", p.name, p.pts);
    return { y, a, b, over: Date.now() >= b, L, A, per, all: D, D: dy, P, py, rec, E, inY };
  })();
  WRAPS[y] = { t: Date.now(), p }; p.catch(() => delete WRAPS[y]); return p;
}
// The place of a member in one of the lists. Everybody with the same number has the same place
const wrapPlace = (C, k, name) => { const l = C.L[k], v = l?.[name]; if (!v) return null; const all = Object.values(l); return { v, n: all.filter((x) => x > v).length + 1, of: all.length }; };
// Only a place in the best half is worth a line
const placeText = (p, by = "") => !p.n || p.n > Math.ceil(p.of / 2) ? "" : `<p>${p.n === 1 ? "Number 1" : `Place ${p.n} of ${p.of}`} in the clan${by}</p>`;
// The type of a member: where they stand highest, compared with how many members did it too
const WRAP_TYPES = { ehb: ["The Grinder", "hours bossed"], voice: ["The Voice", "hours in voice"], messages: ["The Chatterbox", "messages"], loot: ["The Lucky One", "value of drops"], clan: ["The Team Player", "drops with the clan"], pbs: ["The Speedrunner", "new PBs"], log: ["The Collector", "new collection log slots"], events: ["The Event Hunter", "tile points in the bingos"] };
function wrapType(C, name) {
  const l = Object.keys(WRAP_TYPES).map((k) => ({ k, ...wrapPlace(C, k, name) })).filter((x) => x.v).map((x) => ({ ...x, s: (x.n - 1) / x.of })).sort((a, b) => a.s - b.s || b.of - a.of);
  if (!l.length || l[0].s >= .8) return { t: "The Mystery", x: "A quiet year in the clan" };
  const good = l.filter((x) => x.s < .2);
  if (l[0].n > 1 && good.length > 3) return { t: "The All-rounder", x: `In the top 20% of the clan in ${good.length} of ${Object.keys(WRAP_TYPES).length} things` };
  const [t, x] = WRAP_TYPES[l[0].k]; return { t, x: l[0].n === 1 ? `Number 1 of the clan in ${x}` : l[0].s < .5 ? `Place ${l[0].n} of ${l[0].of} in ${x}` : `Best at: ${x}` };
}
// The year of every account of a member, { h: hours, b: { boss: [kills, hours] } }. From the clan's server, and from
// WiseOldMan for an account that is not there yet
const wrapYear = (u, C) => perRsn(u, async (n) => C.A[womKey(n)] || missing(wom(`/players/${enc(n)}/gained?${yearRange(C.y)}`)).then((d) => d && {
  h: Math.max(0, d.data.computed?.ehb?.value.gained || 0),
  b: Object.fromEntries(Object.entries(d.data.bosses).filter(([, b]) => b.kills.gained > 0).map(([m, b]) => [m, [b.kills.gained, Math.max(0, b.ehb.gained)]])),
}));
// Kills and hours per boss in a year, all accounts together
const wrapBosses = async (u, C) => {
  const o = {};
  for (const { d } of await wrapYear(u, C)) for (const [m, [kc, h]] of Object.entries(d.b)) { const e = o[m] ??= { m, kc: 0, h: 0 }; e.kc += kc; e.h += h; }
  return Object.values(o).sort((a, b) => b.h - a.h || b.kc - a.kc);
};
// Hours bossed per month, all accounts together. The history of WiseOldMan is less exact: it has the EHB rates of back then
const wrapMonths = async (u, C) => {
  const l = await perRsn(u, async (n) => C.A[womKey(n)]?.m || womLine(n, "ehb").then((l) => { const at = (t) => (l.findLast((p) => p.t <= t) || l[0])?.v || 0; return Array.from({ length: 12 }, (_, i) => Math.max(0, at(Date.UTC(C.y, i + 1, 1)) - at(Date.UTC(C.y, i, 1)))); }));
  return Array.from({ length: 12 }, (_, i) => sum(l, (x) => x.d[i] || 0));
};

/* ---------- The slides of a member ---------- */
const big = (v, unit) => `<p class="wr-n"><b data-up>${v}</b><span>${unit}</span></p>`;
const best = (l) => l.indexOf(Math.max(...l));
// Twelve months or 24 hours next to each other, with the highest one in colour
const columns = (l, names, say, every = 1) => { const mx = Math.max(...l) || 1, i = best(l); return `<div class="wr-c" role="img" aria-label="${esc(say)}" style="--n:${l.length}">${l.map((v, k) => `<div class="${k === i ? "on" : ""}"><i style="height:${v / mx * 100}%"></i><span>${k % every ? "" : names[k]}</span></div>`).join("")}</div>`; };
const monthBars = (l, unit) => columns(l, MONTHS.map((m) => m[0]), `Per month: ${l.map((v, i) => `${MONTHS[i]} ${num(v)}`).join(", ")} ${unit}`) + `<p>Busiest month: ${MONTHS[best(l)]}, ${num(Math.max(...l))} ${unit}</p>`;
async function wrapSlides(u, C) {
  const n = u.displayName, k = normName(n), S = [], is = (w) => normName(nameOf(w)) === k, mine = (x) => x.who.some(is), at = (key) => wrapPlace(C, key, n), slide = (id, html, o = {}) => S.push({ id, html, ...o });
  // Without the clan's server the lists only have the accounts in the WiseOldMan group. Then the number of a member still has all their accounts, when WiseOldMan answers in time
  const late = new Promise((ok) => setTimeout(ok, 5000, []));
  const [rows, log, year] = await Promise.all([dropRows(u, memberDrops(C.all.filter(C.inY), n)).catch(() => []), rankLog().catch(() => []), Promise.race([wrapYear(u, C).catch(() => []), late])]);
  const D = C.D.filter(mine).sort((a, b) => b.v - a.v), runs = pbRuns(C.P, n).filter((p) => p.pb && C.inY(p)), type = wrapType(C, n);
  slide("start", `<p class="lead">Sanity Wrapped ${C.y}</p><h1 class="huge fit">${esc(n)}</h1><p class="wr-t">${rankIcon(u.rank_name)}${esc(cap(u.rank_name))}, in the clan since ${date(Date.parse(u.joinDate))}</p>${C.over ? "" : `<p class="mu">${C.y} is not over yet. These are the numbers until today.</p>`}`, { side: `<div class="model" ${u.rsns.length ? `data-model="${esc(u.rsns.join("|"))}"` : ""}><p class="model-note">Loading character</p><button class="model-pause" hidden></button></div>` });

  const own = sum(year, (x) => x.d.h), h = own >= .5 ? { ...at("ehb"), v: Math.max(own, at("ehb")?.v || 0) } : at("ehb");
  if (h) {
    slide("hours", `<h2>Hours bossed</h2>${big(num(h.v), h.v >= 48 ? `hours, or ${dec(h.v / 24)} days without a break` : "hours")}${placeText(h)}`, { side: '<div data-later></div><p class="mu">Efficient hours (EHB) from WiseOldMan</p>', later: () => wrapMonths(u, C).then((l) => Math.max(...l) >= 1 ? monthBars(l, "hours") : "") });
    slide("boss", '<h2>Favourite boss</h2><div data-later></div>', { later: () => wrapBosses(u, C).then((l) => {
      if (!l.length) return '<p class="wr-t">No kills were counted.</p>';
      const [f, ...r] = l, mx = f.h || 1; return `${bossM(f.m, 900, "boss")}<p class="wr-w">${esc(bossName(f.m))}</p>${big(num(f.kc), `kills in ${num(f.h)} hours`)}${r.length ? `<ol class="wr-l">${r.slice(0, 3).map((b) => `<li>${ico(bossIcon(b.m))}<span>${esc(bossName(b.m))}</span><b>${num(b.kc)}</b><i style="width:${b.h / mx * 100}%"></i></li>`).join("")}</ol>` : ""}<p>${l.length} different ${l.length === 1 ? "boss" : "bosses"} in ${C.y}</p>`;
    }) });
  }
  const d = at("drops");
  if (d) {
    const loot = at("loot"), clan = at("clan"), days = {}; for (const x of D) (days[new Date(x.t).toDateString()] ??= []).push(x);
    const items = {}; for (const x of D) { const i = itemId(x.notes); if (i) (items[i] ??= { x, c: 0 }).c++; }
    const lucky = Object.values(days).sort((a, b) => b.length - a.length)[0];
    slide("drops", `<h2>Drops</h2>${big(num(d.v), `${d.v === 1 ? "drop" : "drops"}${loot ? `, worth ${gp(loot.v * 1e6)}${D.some((x) => x.who.length > 1) ? " before the split" : ""}` : ""}`)}${placeText(loot || d, loot ? ", by value" : "")}${clan ? `<p>${clan.v === d.v ? "All of them" : num(clan.v)} together with clan members</p>` : ""}${lucky.length > 2 ? `<p>Best day: ${date(lucky[0].t)}, with ${lucky.length} drops</p>` : ""}`,
      { side: `<ul class="wr-i">${Object.values(items).sort((a, b) => b.x.v - a.x.v).slice(0, 12).map(({ x, c }) => `<li data-tip="${esc(dropName(x))}${x.v ? ", " + gp(x.v * 1e6) : ""}">${ico(itemId(x.notes), dropName(x))}${c > 1 ? `<b>${c}x</b>` : ""}</li>`).join("")}</ul>` });
    if (D[0].v > 0) { const w = D[0].who.filter((x) => !is(x)); slide("best", `<h2>Best drop</h2><p class="wr-w">${esc(dropName(D[0]))}</p>${big(gp(D[0].v * 1e6), `on ${date(D[0].t)}`)}${w.length ? `<p>With ${names(w)}</p>` : ""}`, { side: `<div class="wr-big">${ico(itemId(D[0].notes))}</div>` }); }
  }
  const pets = rows.filter((r) => r.pet && C.inY(r));
  if (pets.length) slide("pets", `<h2>Pets</h2>${big(num(pets.length), pets.length === 1 ? "new pet" : "new pets")}<p>${pets.slice(0, 6).map((r) => esc(cap1(r.item))).join(", ")}${pets.length > 6 ? ` and ${pets.length - 6} more` : ""}</p>`, { side: `<ul class="wr-i few">${pets.slice(0, 6).map((r) => `<li data-tip="${esc(r.item)}">${ico(r.icon, r.item)}</li>`).join("")}</ul>` });
  const p = at("points"), steps = rankSteps(log, n).filter((c) => C.inY(c)), up = steps.length && steps.at(-1).b > steps[0].a;
  // Only the steps to a rank that was not reached before
  let high = steps[0]?.a; const ups = steps.filter((c) => c.b > high && (high = c.b));
  if (p || up) slide("points", `<h2>Clan points</h2>${p ? big(num(p.v), `points, ${num(+u.points || 0)} in total`) + placeText(p) : ""}${up ? `<p>From ${esc(cap(steps[0].was))} to ${esc(cap(ups.at(-1).to))}</p>` : ""}`, up ? { side: `<ol class="wr-r">${[{ to: steps[0].was }, ...ups].slice(-5).map((c) => `<li>${rankIcon(c.to)}<b>${esc(cap(c.to))}</b><span>${c.t ? date(c.t) : `Start of ${C.y}`}</span></li>`).join("")}</ol>` } : {});
  const q = at("pbs");
  if (q) {
    const won = C.rec.filter((x) => mine(x.q)), faster = runs.filter((x) => x.d).sort((a, b) => a.d / (a.s - a.d) - b.d / (b.s - b.d))[0], B = pbBoards(C.P), i = (x) => pbInfo(x.b);
    const top = Object.keys(B).map((key) => ({ key, x: pbPlace(B[key], n) })).filter((x) => x.x && C.inY(x.x.p)).sort((a, b) => a.x.n - b.x.n || b.x.of - a.x.of).slice(0, 5);
    slide("pbs", `<h2>Personal bests</h2>${big(num(q.v), q.v === 1 ? "new PB" : "new PBs")}${placeText(q)}${won.length ? `<p class="wr-t">${plural(won.length, "clan record")} broken</p>` : ""}${faster ? `<p>Biggest step: ${esc(i(faster).n)}, ${size(faster.n).toLowerCase()}. ${pbTime(-faster.d)} faster, to ${pbTime(faster.s)}</p>` : ""}`,
      { side: top.length ? `<p class="lead">Best places in the hiscores</p><ol class="wr-l">${top.map(({ x }) => `<li>${ico(bossIcon(i(x.p).m))}<span>${esc(i(x.p).n)}, ${size(x.p.n).toLowerCase()}<small>${pbTime(x.p.s)}</small></span><b>${x.n}<small> of ${x.of}</small></b></li>`).join("")}</ol>` : "" });
  }
  const mates = {}; for (const x of [...D, ...runs]) for (const w of new Set(x.who.map(nameOf))) if (!is(w) && userOf(w)) mates[w] = (mates[w] || 0) + 1;
  const M = Object.entries(mates).sort((a, b) => b[1] - a[1]);
  if (M.length) slide("team", `<h2>Partner in crime</h2><p class="wr-w fit">${who(M[0][0])}</p>${big(num(M[0][1]), M[0][1] === 1 ? "drop or PB together" : "drops and PBs together")}<p>${M.length === 1 ? "The only clan member" : `One of ${M.length} clan members`} on the same drop or PB</p>`, { side: `<ol class="wr-m">${M.slice(0, 5).map(([w, v]) => `<li>${ava(w)}<b>${who(w)}</b><span>${num(v)}</span></li>`).join("")}</ol>` });
  const won = (await winners().catch(() => [])).filter((w) => String(w.d).includes(C.y) && new Set([n, ...u.rsns].map(hofKey)).size && w.who.some((x) => [n, ...u.rsns].some((r) => hofKey(r) === hofKey(x))));
  const played = C.E.map((e) => { const x = e.players.find((r) => normName(r.name) === k), l = e.players.filter((r) => r.in || r === x), t = x && e.teams.find((r) => r.id === x.team); return t && { e, x, t, place: e.teams.indexOf(t) + 1, mvp: l.indexOf(x) + 1, of: l.length }; }).filter(Boolean).sort((a, b) => a.place - b.place || a.mvp / a.of - b.mvp / b.of);
  if (played.length || won.length) {
    const f = played[0]; slide("events", `<h2>Events</h2>${won.length ? big(num(won.length), won.length === 1 ? `event won: ${esc(won[0].n)}` : "events won") : big(f.place + (["st", "nd", "rd"][f.place - 1] || "th"), `place with ${esc(f.t.name)}, ${esc(f.e.name)}`)}${f ? `<p>${dec(sum(played, (x) => x.x.pts))} tile points and ${plural(sum(played, (x) => x.x.drops), "drop")} for the team</p>` : ""}`,
      { side: played.length ? `<ol class="wr-l">${played.map((x) => `<li>${bossIcon(snake(EVENT_BOSS[x.e.id])) ? ico(bossIcon(snake(EVENT_BOSS[x.e.id]))) : ico(null)}<span>${esc(x.e.name)}<small>${esc(x.t.name)}${x.mvp <= x.of / 2 ? `, MVP place ${x.mvp} of ${x.of}` : `, ${plural(x.x.drops, "drop")}`}</small></span><b>${x.place}<small> of ${x.e.teams.length}</small></b></li>`).join("")}</ol>` : "" });
  }
  const daysIn = Math.max(1, (Math.min(Date.now(), C.b) - Math.max(C.a, Date.parse(u.joinDate) || 0)) / 864e5);
  const m = at("messages"); if (m) slide("messages", `<h2>Messages in Discord</h2>${big(num(m.v), m.v === 1 ? "message" : "messages")}${placeText(m)}${m.v / daysIn >= 1 ? `<p>${num(m.v / daysIn)} every day</p>` : ""}`, { side: monthBars(C.per.messages[n], "messages") });
  const v = at("voice"); if (v && v.v >= 1) slide("voice", `<h2>In voice</h2>${big(num(v.v), v.v >= 48 ? `hours, or ${dec(v.v / 24)} days in a row` : "hours")}${placeText(v)}`, { side: monthBars(C.per.voice[n], "hours") });
  const g = at("log"); const slots = rows.filter((r) => r.clog && r.icon && C.inY(r)).slice(0, 12);
  if (g) slide("log", `<h2>Collection log</h2>${big(num(g.v), g.v === 1 ? "new slot" : "new slots")}${placeText(g)}`, { side: slots.length && `<ul class="wr-i">${slots.map((r) => `<li data-tip="${esc(r.item)}">${ico(r.icon, r.item)}</li>`).join("")}</ul>` });
  const T = [...D, ...runs].map((x) => new Date(x.t));
  if (T.length > 4) {
    const H = Array(24).fill(0), W = Array(7).fill(0); for (const t of T) { H[t.getHours()]++; W[t.getDay()]++; }
    const i = best(H), hh = (x) => String(x % 24).padStart(2, "0") + ":00";
    slide("time", `<h2>Best time to play</h2><p class="wr-n"><b>${hh(i)}</b><span>to ${hh(i + 1)}</span></p><p>${H[i]} drops and PBs in this hour</p><p>Best day of the week: ${["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][best(W)]}</p>`, { side: columns(H, H.map((_, x) => String(x)), `Drops and PBs per hour of the day: ${H.map((x, j) => `${hh(j)} ${x}`).join(", ")}`, 3) + '<p class="mu">When drops and PBs were submitted, in your own time zone</p>' });
  }
  const facts = [h && [num(h.v), "hours bossed"], loot(at("loot")), d && [num(d.v), d.v === 1 ? "drop" : "drops"], q && [num(q.v), q.v === 1 ? "new PB" : "new PBs"], m && [num(m.v), "messages"], v && v.v >= 1 && [num(v.v), "hours in voice"], g && [num(g.v), "new log slots"], p && [num(p.v), "clan points"]].filter(Boolean).slice(0, 6);
  slide("end", `<p class="lead">${esc(n)} is</p><h2 class="huge wr-type">${type.t}</h2><p class="wr-t">${type.x}</p><div class="row"><button class="btn" data-copy>Copy link</button><button class="btn ghost" data-pic="copy" hidden>Copy picture</button><button class="btn ghost" data-pic="save">Save picture</button></div><p class="wr-ok" role="status"></p><p><a href="#wrapped">The year of the clan</a></p>`, { side: '<canvas class="wr-card" width="1080" height="1350" role="img"></canvas>', card: { n, C, type, facts, u } });
  return S;
}
const loot = (x) => x && [gp(x.v * 1e6), "in drops"];

/* ---------- The picture to share ---------- */
const picOf = (src) => new Promise((ok) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
async function wrapCard(cv, { n, C, type, facts, u }) {
  const y = C.y, c = cv.getContext("2d"), W = cv.width, H = cv.height, dis = '"Big Shoulders Display", Impact, sans-serif', body = 'Barlow, "Segoe UI", sans-serif';
  cv.setAttribute("aria-label", `${n}, Sanity Wrapped ${y}. ${type.t}. ${facts.map((f) => f.join(" ")).join(", ")}`);
  const svg = (s) => picOf("data:image/svg+xml," + enc(s.replace("<svg ", `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" `)));
  const [back, front] = scene("dawn", n.length + 2, W, H, .3), top = await wrapBosses(u, C).catch(() => []), art1 = top.find((b) => BOSS_ART[b.m]);
  const [bg, fg, pic] = await Promise.all([svg(back), svg(front), art1 && picOf(art(BOSS_ART[art1.m].replace(/ /g, "_") + ".png", 700)), ...['900 90px "Big Shoulders Display"', "600 34px Barlow"].map((f) => document.fonts.load(f).catch(() => {}))]);
  c.fillStyle = "#050913"; c.fillRect(0, 0, W, H); if (bg) c.drawImage(bg, 0, 0, W, H);
  if (pic) { const k = Math.min(620 / pic.width, 620 / pic.height); c.drawImage(pic, W - pic.width * k - 30, 640 - pic.height * k / 2, pic.width * k, pic.height * k); }
  if (fg) c.drawImage(fg, 0, 0, W, H);
  const text = (s, x, y1, px, font, col, max = W - x - 60) => { do { c.font = font(px); } while (c.measureText(s).width > max && (px -= 4) > 20); c.fillStyle = col; c.fillText(s, x, y1); };
  const D = (px) => `900 ${px}px ${dis}`, B = (px) => `600 ${px}px ${body}`;
  text(`SANITY WRAPPED ${y}`, 60, 110, 46, D, "#a5f3fc"); text(n, 60, 250, 150, D, "#eefbff"); text(type.t, 60, 345, 84, D, "#fbbf24"); text(type.x, 60, 398, 34, B, "#e9f1fa");
  c.fillStyle = "#050913d9"; c.fillRect(0, H - 430, W, 430);
  facts.forEach(([a, b], i) => { const x = 60 + i % 3 * 330, y1 = H - 310 + (i / 3 | 0) * 170; text(a, x, y1, 92, D, "#eefbff", 300); text(b, x, y1 + 44, 32, B, "#a9b8cd", 300); });
  text("sanityosrs.com", 60, H - 36, 32, B, "#22d3ee");
}

/* ---------- The pages ---------- */
function wrapped(y, name, i) {
  y = +y || WRAP_YEAR; if (y < WRAP_FIRST || y > WRAP_YEAR) y = WRAP_YEAR;
  if (!name) return wrapHome(y);
  const u = userOf(name); if (!u) { main.innerHTML = head("Member not found", `Nobody in the clan is called ${esc(name)}. They may have left or changed their name.`) + `<div class="wrap body"><a class="btn" href="#wrapped">Wrapped ${y}</a></div>`; return; }
  document.title = `${u.displayName}, Sanity Wrapped ${y}`;
  main.innerHTML = '<section class="wr" aria-label="Wrapped"></section>';
  fill($(".wr"), wrapClan(y).then((C) => wrapSlides(u, C)), (S, el) => {
    const [back, front] = [scene("night", u.displayName.length + 4), scene("dawn", u.displayName.length + 9)].map((s) => s.join("")), still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.innerHTML = `<div class="wr-bg">${back}</div><div class="wr-bg">${front}</div><nav class="wr-p wrap" aria-label="Slides">${S.map((s, k) => `<button data-to="${k}" aria-label="Slide ${k + 1} of ${S.length}"></button>`).join("")}</nav><div class="wr-s" aria-live="polite"></div><div class="wr-b wrap"><button class="btn ghost" data-step="-1">Back</button><span></span><button class="btn" data-step="1">Next</button></div>`;
    let at = Math.min(Math.max((+i || 1) - 1, 0), S.length - 1);
    const show = () => {
      const s = S[at], st = $(".wr-s", el); st.innerHTML = `<div class="wrap wr-in ${s.side ? "two" : ""}" data-s="${s.id}"><div class="wr-x">${s.html}</div>${s.side ? `<div class="wr-y">${s.side}</div>` : ""}</div>`;
      $$(".wr-bg", el).forEach((b, k) => b.classList.toggle("on", k === at % 2)); $$("[data-to]", el).forEach((b, k) => { b.classList.toggle("on", k <= at); b.toggleAttribute("aria-current", k === at); });
      $(".wr-b span", el).textContent = `${at + 1} of ${S.length}`; $("[data-step='-1']", el).disabled = !at; $("[data-step='1']", el).disabled = at === S.length - 1;
      if (s.later) fill($("[data-later]", st), s.later(), (h, e) => { e.innerHTML = h; });
      if (s.card) { wrapCard($("canvas", st), s.card).catch((e) => console.warn(e)); $("[data-pic=copy]", st).hidden = !(navigator.clipboard?.write && globalThis.ClipboardItem); }
      if (!still && !document.hidden) $$("[data-up]", st).forEach(countUp);
      avatars(); dispatchEvent(new Event("page"));
    };
    const go = (k) => { if (k < 0 || k >= S.length || k === at) return; at = k; history.replaceState(null, "", `${wrapLink(u.displayName, y)}${at ? "/" + (at + 1) : ""}`); show(); };
    el.onclick = async (e) => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.to) return go(+b.dataset.to); if (b.dataset.step) return go(at + +b.dataset.step);
      const ok = $(".wr-ok", el), url = `${LIVE}/${wrapLink(u.displayName, y)}`;
      try {
        if ("copy" in b.dataset) { await navigator.clipboard.writeText(url); ok.textContent = "The link is copied."; }
        else if (b.dataset.pic) {
          const blob = new Promise((r, no) => $("canvas", el).toBlob((x) => x ? r(x) : no(new Error("no picture")), "image/png"));
          if (b.dataset.pic === "copy") { await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]); ok.textContent = "The picture is copied. Paste it in Discord."; }
          else { const a = document.createElement("a"); a.href = URL.createObjectURL(await blob); a.download = `sanity-wrapped-${y}-${snake(u.displayName)}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4); }
        }
      } catch (err) { console.warn(err); ok.textContent = "copy" in b.dataset ? `Copy this link: ${url}` : "That did not work in this browser."; }
    };
    let x0 = null; el.ontouchstart = (e) => { x0 = e.target.closest(".model") ? null : [e.touches[0].clientX, e.touches[0].clientY]; };
    el.ontouchend = (e) => { if (!x0) return; const dx = e.changedTouches[0].clientX - x0[0], dy = e.changedTouches[0].clientY - x0[1]; x0 = null; if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) go(at + (dx < 0 ? 1 : -1)); };
    wrapped.key = (e) => { if (!el.isConnected || e.altKey || e.ctrlKey || e.metaKey || e.target.closest?.("input")) return; if (e.key === "ArrowRight") go(at + 1); if (e.key === "ArrowLeft") go(at - 1); };
    show();
  }, `Loading ${y}. The first time takes a few seconds`);
}
document.addEventListener("keydown", (e) => wrapped.key?.(e));
// A number that counts up. The end is always the real text
function countUp(e) {
  const end = e.textContent, m = /[\d.,]+/.exec(end), v = m && parseFloat(m[0].replace(/,/g, "")), d = (m?.[0].split(".")[1] || "").length; if (!v) return;
  const t0 = performance.now(), step = (t) => { const k = Math.min(1, (t - t0) / 800), x = v * (1 - (1 - k) ** 3); e.textContent = k < 1 ? end.replace(m[0], x.toLocaleString("en-GB", { minimumFractionDigits: d, maximumFractionDigits: d })) : end; if (k < 1 && e.isConnected) requestAnimationFrame(step); };
  requestAnimationFrame(step); setTimeout(() => { e.textContent = end; }, 1200);
}
function wrapHome(y) {
  document.title = `Sanity Wrapped ${y}`;
  const [back, front] = scene("dawn", 3, 1600, 420, .3);
  main.innerHTML = `<section class="poster short wr-h">${back}${front}<div class="wrap poster-in"><p class="lead">The year in numbers</p><h1 class="huge">Wrapped ${y}</h1><div class="find wr-f"><label for="wr-q">Open your own year</label><input id="wr-q" type="search" placeholder="Your name" autocomplete="off"><div class="find-list" hidden></div></div></div></section><div class="wrap body" id="wr-c"></div>`;
  const q = $("#wr-q"), fl = q.nextElementSibling;
  q.oninput = q.onfocus = () => { const s = q.value.toLowerCase().trim(), l = USERS.filter((u) => [u.displayName, ...u.rsns].some((r) => r.toLowerCase().includes(s))).sort((a, b) => b.displayName.toLowerCase().startsWith(s) - a.displayName.toLowerCase().startsWith(s) || a.displayName.localeCompare(b.displayName)).slice(0, 8); fl.hidden = !s; fl.innerHTML = l.map((u) => `<a href="${wrapLink(u.displayName, y)}">${esc(u.displayName)}<span>${esc(cap(u.rank_name))}</span></a>`).join("") || '<p class="note">Nobody found</p>'; };
  q.onkeydown = (e) => { if (e.key === "Enter") $("a", fl)?.click(); };
  fill($("#wr-c"), wrapClan(y), (C, el) => {
    const all = (k) => sum(Object.values(C.L[k] || {}), (v) => v), top = (k, t, f = num) => C.L[k] ? `<section class="panel"><h2>${t}</h2>${barList(Object.entries(C.L[k]).map(([name, v]) => ({ name, v })).sort((a, b) => b.v - a.v).slice(0, 5), f)}</section>` : "", fig = (t, v) => v ? `<div><dt>${t}</dt><dd>${v}</dd></div>` : "";
    const D = [...C.D].sort((a, b) => b.v - a.v)[0];
    el.innerHTML = `${C.over ? "" : `<p class="note">${y} is not over yet. These are the numbers until today.</p>`}<dl class="figs wide wr-g">${fig("Hours bossed", num(all("ehb"))) + fig("Drops", num(C.D.length)) + fig("Value of all drops", gp(sum(C.D, (d) => d.v) * 1e6)) + fig("Clan records broken", num(C.rec.length)) + fig("PBs submitted", num(C.py.length)) + fig("Messages in Discord", num(all("messages"))) + fig("Hours in voice", num(all("voice"))) + fig("New log slots", num(all("log")))}</dl>
      ${D ? `<p class="wr-d">${ico(itemId(D.notes))}<span>Best drop of the year: <b>${esc(dropName(D))}</b>, ${gp(D.v * 1e6)}, by ${names(D.who)} on ${date(D.t)}</span></p>` : ""}
      <div class="wr-tops">${top("ehb", "Hours bossed")}${top("loot", "Value of drops", (v) => gp(v * 1e6))}${top("clan", "Drops with the clan")}${top("pbs", "New PBs")}${top("messages", "Messages")}${top("voice", "Hours in voice")}${top("log", "New log slots")}${top("events", "Tile points", dec)}</div>
      <p class="faint">Only members who are in the clan now are counted in the lists.</p>`;
  }, `Loading ${y}. The first time takes a few seconds`);
}
