"use strict";
/* Wrapped: the year of a member in slides, and the year of the clan.
   #wrapped shows the clan, #wrapped/2026/Name the member, #wrapped/2026/Name/4 one slide,
   #wrapped/2026/Name/with/Other the card of two members.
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
// Diary carries. Everybody who carried gets points for the run, and an elite and a master time in one run are two rows of points.
// Whoever is in that PB without points for a tier was carried to it. So in one run somebody can carry at elite and be carried at master.
// Since July 2026 the note has the number of the PB. Before that people posted a drop for it themselves, see carryPbs
// { p: PB, by: { carrier: points }, to: { carrier: [who they carried] }, who: [everybody who was carried] }
function wrapCarries(diary, P, D) {
  const o = {}, old = {}, pb = new Map(P.map((p) => [p.id, p])), drops = new Set(), used = new Set();
  for (const x of diary) if (pointKind(x) === "carry") {
    const i = +/\bpb #(\d+)/i.exec(x.note)?.[1] || 0, w = nameOf(x.n);
    if (i && !pb.has(i)) continue; // the PB is not there anymore, so it was a test or a mistake
    const r = i ? o[i] ??= { p: pb.get(i), by: {}, tiers: {} } : old[x.t + x.note] ??= { t: x.t, note: x.note, by: {}, tiers: {} };
    r.by[w] = (r.by[w] || 0) + x.p; (r.tiers[i ? x.note.split(" ")[0].toLowerCase() : "any"] ??= new Set()).add(w);
  }
  // The ones with the fewest possible PBs choose first
  const L = Object.values(old).sort((a, b) => a.t - b.t).map((r) => ({ r, pbs: carryPbs(r, P, D, drops) })).sort((a, b) => a.pbs.length - b.pbs.length);
  for (const { r, pbs } of L) {
    const p = pbs.find((x) => !used.has(x)), same = p && o[p.id];
    if (p) used.add(p);
    if (same) { for (const w in r.by) if (same.by[w]) same.by[w] += r.by[w]; } // posted by hand, and the bot gave points too: one run
    else o[p ? p.id : r.t + r.note] = { ...r, p };
  }
  return Object.values(o).map(({ p, by, tiers }) => {
    const team = [...new Set((p?.who || []).map(nameOf))], to = {};
    for (const s of Object.values(tiers)) for (const w of s) to[w] = [...new Set([...to[w] || [], ...team.filter((n) => !s.has(n))])];
    return { p, by, to, who: [...new Set(Object.values(to).flat())] };
  });
}
// The PBs that a carry without a number can be for, the best one first. The drop has the carriers and is posted after the PB, which has the whole team.
// A carrier gets 25 points for each elite and 50 for each master time, so the points say how many were carried
function carryPbs(r, P, D, drops) {
  const by = Object.keys(r.by), [, name, v] = /^(.*?),\s*(\d+)\s*,\s*\d+$/.exec(r.note) || [], team = (x) => new Set(x.who.map(nameOf)), all = (x) => by.every((w) => team(x).has(w));
  const d = name && D.filter((x) => !drops.has(x) && x.st === "APPROVED" && x.v === +v && x.t <= r.t && normDrop(x.notes) === normDrop(name) && team(x).size === by.length && all(x)).sort((a, b) => b.t - a.t)[0];
  if (!d) return [];
  drops.add(d);
  return P.filter((p) => p.t < d.t + 9e5 && p.t > d.t - 36 * 36e5 && p.n > by.length && all(p))
    .map((p) => { const n = p.n - by.length, ago = Math.abs(d.t - p.t); return { p, n, ago, now: ago < 9e5, fits: [25, 50, 75].includes(v / by.length / n) }; })
    .filter((x) => x.fits || x.now).sort((a, b) => b.fits - a.fits || b.now - a.now || a.n - b.n || a.ago - b.ago).map((x) => x.p);
}
// What everybody did in a year: { list: { ehb, messages, voice, ... }, each { name: number } }. Null when a source gives no answer
const WRAPS = {};
function wrapClan(y) {
  const old = WRAPS[y]; if (old && Date.now() - old.t < 6e5) return old.p;
  const p = (async () => {
    const [S] = await Promise.all([wrapSaved(y), users()]), A = S?.accounts || {};
    const a = Date.UTC(y, 0, 1), b = Date.UTC(y + 1, 0, 1), last = Date.now() >= b ? 11 : new Date().getUTCMonth(), inY = (x) => x.t >= a && x.t < b;
    const group = (metric) => wom(`/groups/${GROUP}/gained?metric=${metric}&${yearRange(y)}&limit=50`).catch(() => null);
    const [act, ehb, D, P, pt, evs] = await Promise.all([
      ...S ? [null, null, S.drops.map(([Id, submitter, member_names, notes, value, status_name, t]) => ({ ...smallDrop({ Id, submitter, member_names, notes, value, status_name }), t: t * 1000 })),
        S.pbs.map(([id, b, n, time, who, t, st]) => ({ id, b, n: +n || 1, s: secs(time), who: list(who), img: "", t: t == null ? NaN : t * 1000, ok: st === 2 })), []] : [Promise.all(Array.from({ length: last + 1 }, (_, i) => api(`/monthactivity?month=${y}-${String(i + 1).padStart(2, "0")}`, i < last ? 720 : 10))).catch(() => null),
      group("ehb"), wrapLog(drops, "drops", "/drops", smallDrop, 8000, a), pbs(), wrapLog(points, "points", "/points", smallPoint, 15000, a)],
      eventList().then((l) => Promise.all(l.filter((e) => e.start >= a && e.start < b && e.end < Date.now()).map((e) => eventData(e.id).catch(() => null)))).catch(() => []),
    ]);
    const L = {}, add = (k, n, v) => { const u = userOf(n); if (u && v > 0) { const o = L[k] ??= {}; o[u.displayName] = (o[u.displayName] || 0) + v; } }, per = { messages: {}, voice: {} };
    for (const r of new Map((ehb || []).map((r) => [r.player.id, r])).values()) add("ehb", r.player.displayName, r.data.gained);
    (act || []).forEach((m, i) => { for (const x of m.members) for (const [k, v] of [["messages", x.messages], ["voice", x.voiceHours]]) { add(k, x.displayName, v); (per[k][x.displayName] ??= Array(12).fill(0))[i] = v; } });
    if (S) {
      const W = {}; for (const n in NAMES) W[womKey(n)] ??= NAMES[n].displayName;
      // All accounts of a member, or what they have in the WiseOldMan group when that is more: those lists are newer
      const group = {}; for (const n in S.ehb) group[W[n]] = (group[W[n]] || 0) + S.ehb[n];
      for (const u of USERS) add("ehb", u.displayName, Math.max(sum(u.rsns, (n) => A[womKey(n)]?.h || 0), group[u.displayName] || 0));
      for (const n in S.points) add("points", n, S.points[n]);
      for (const k in per) for (const n in S[k]) { per[k][n] = S[k][n]; add(k, n, sum(S[k][n], (v) => v)); }
    }
    const dy = D.filter((d) => d.st === "APPROVED" && inY(d) && realDrop(d)), py = P.filter(inY), fresh = new Set(), rec = clanRecords(P).flatMap((r) => r.H.slice(1).filter(inY).map((q) => ({ r, q })));
    for (const d of dy) for (const w of new Set(d.who.map(nameOf))) { add("drops", w, 1); add("loot", w, d.v); if (d.who.filter((x) => userOf(x)).length > 1) add("clan", w, 1); }
    for (const u of USERS) { const r = pbRuns(P, u.displayName).filter((x) => x.pb && inY(x)); if (r.length) add("pbs", u.displayName, r.length); for (const x of r) fresh.add(x.id); }
    for (const x of pt.filter(inY)) add("points", x.n, x.p);
    const diary = S ? (S.diary || []).map(([n, p, note, t]) => ({ n, p, note, t: t * 1000 })) : pt.filter((x) => inY(x) && x.p > 0 && /diary/i.test(x.note)), carry = wrapCarries(diary, P, D);
    for (const r of carry) for (const w in r.by) add("carries", w, 1);
    const chat = S?.chat || null; // what the messages are about. Only the clan's server knows that
    for (const n in chat?.people || {}) {
      const c = chat.people[n]; for (const k in c.h) add("h." + k, n, c.h[k]);
      for (const k in c.p) { const [count, top, avg] = c.p[k]; if (k === "rngdle") add("p." + k, n, top); else if (count >= PUZZLE_MIN) add("p." + k, n, avg); }
    }
    const E = evs.filter(Boolean); for (const e of E) for (const p of e.players) add("events", p.name, p.pts);
    return { y, a, b, over: Date.now() >= b, L, A, per, all: D, D: dy, P, py, runs: py.filter((x) => fresh.has(x.id)), rec, E, inY, diary, carry, chat, mic: S?.mic || {} }; // runs: the ones that were a PB for at least one in the team
  })();
  WRAPS[y] = { t: Date.now(), p }; p.catch(() => delete WRAPS[y]); return p;
}
// The place of a member in one of the lists. Everybody with the same number has the same place
const wrapPlace = (C, k, name) => { const l = C.L[k], v = l?.[name]; if (!v) return null; const all = Object.values(l); return { v, n: all.filter((x) => x > v).length + 1, of: all.length }; };
// Only a place in the best half is worth a line
const placeText = (p, by = "") => !p.n || p.n > Math.ceil(p.of / 2) ? "" : `<p>${p.n === 1 ? "Number 1" : `Place ${p.n} of ${p.of}`} in the clan${by}</p>`;
// The title of a member. The first name is for number 1 of the clan, the rest of the list shares the others
const WRAP_TYPES = {
  ehb: ["hours bossed", "The No-Lifer", "Allergic to Grass", "Arse-Shaped Chair", "Married to the Boss", "The Grinder", "What Is a Shower?"],
  voice: ["hours in voice", "Never Shuts Up", "The Heavy Breather", "Discord Furniture", "The Hot Mic", "The Voice", "Push to Never Stop Talking"],
  messages: ["messages", "The Chatterbox", "Shitposter General", "Verbal Diarrhoea", "The Yapper", "The Keyboard Warrior", "Cannot Be Muted"],
  loot: ["value of drops", "Lucky Bastard", "Spooned Since Birth", "The Loot Goblin", "The Walking Bank", "RNG's Favourite Child"],
  clan: ["drops with the clan", "The Team Player", "Friends With Benefits", "The Split Enjoyer", "The Party Animal", "Never Raids Alone"],
  pbs: ["new PBs", "The Speedrunner", "Premature Finisher", "The Tick Goblin", "In and Out in Two Minutes", "The Speed Demon"],
  carries: ["diary carries", "The Taxi Driver", "Back Pain", "The Forklift", "The Babysitter", "The Pack Mule"],
  events: ["tile points in the bingos", "The Tile Goblin", "Bingo Nan", "The Event Hunter", "Sweats for a Badge", "Sleeps After the Bingo"],
};
// The subjects the server counts in the messages (CHAT_WORDS in flaskApp.py), and what to say about whoever can't stop
const TALK = {
  cats: ["Cats", "Probably typed with one on the keyboard"], dogs: ["Dogs", "Who's a good member?"], food: ["Food", "Always eating, never sharing"], drinks: ["Beer and pubs", "Cheers"], coffee: ["Coffee", "Blood type: espresso"],
  football: ["Football", "It's coming home. Next time"], gym: ["The gym", "Do you even raid?"], sleep: ["Sleep", "And still online at 3 am"], work: ["Work", "Paid to be on Discord"], movies: ["Movies and series", "No spoilers please"], music: ["Music", "Pass the aux"],
  weather: ["The weather", "Has not been outside to check"], cars: ["Cars", "Run energy is for the poor"], holiday: ["Holidays", "Still did the dailies"], money: ["Money", "Real money, for once"], games: ["Other games", "Traitor"], christmas: ["Christmas", "Is it December yet?"],
  deadman: ["Deadman", "Sit"], leagues: ["Leagues", "The main game can wait"], hunt: ["The Hunt", "Still looking"], tob: ["Theatre of Blood", "Lives there"], cox: ["Chambers of Xeric", "One more raid"], toa: ["Tombs of Amascut", "Raid level: too high"], nex: ["Nex", "Split or FFA?"], doom: ["Doom of Mokhaiotl", "One delve deeper"], yama: ["Yama", "Signed the contract"], colosseum: ["Colosseum and Inferno", "Good luck with the last wave"],
  diary: ["The clan diary", "Just one more time"], bingo: ["Bingo", "Is it bingo yet?"], purples: ["Purples", "It was a white light again"], luck: ["Luck", "It is never a skill issue"], ironman: ["Ironmen", "Yes, we know. Everybody knows"], puzzles: ["Daily puzzles", "The dailies that matter"],
};
const PUZZLES = { maptap: "MapTap", krillion: "Krillion", rngdle: "RNGdle" }, PUZZLE_MIN = 5; // results before an average counts
// Habits in the chat: [the lowest number that is worth a line, what it is]
const HABITS = { streak: [7, "days in a row with a message"], silence: [5, "times the last message before an hour of silence"], pinged: [50, "pings from clan members"], gz: [10, "messages with gz"], ffs: [10, "messages with ffs"], swear: [25, "messages with a swear word"] };
// The subjects of a member, the most unusual one first: { k, v: messages, x: times the clan average }. A few messages about
// something rare weigh less than a lot about something common
function talkOf(C, n) {
  const P = C.chat?.people, p = P?.[n]; if (!p) return [];
  C.chat.sum ??= Object.values(P).reduce((o, q) => { o.n += q.n; for (const k in q.w) o.w[k] = (o.w[k] || 0) + q.w[k]; return o; }, { n: 0, w: {} });
  const all = C.chat.sum; return Object.entries(p.w).filter(([k]) => TALK[k]).map(([k, v]) => { const e = all.w[k] * p.n / all.n; return { k, v, x: v / e, z: (v - e) / Math.sqrt(e) }; }).sort((a, b) => b.z - a.z);
}
// The two subjects of every month that stand out the most against the rest of the year
const talkMonths = (c) => {
  const all = sum(c.total, (v) => v); return c.total.map((n, i) => Object.entries(c.months).filter(([k, v]) => TALK[k] && v[i] >= 40).map(([k, v]) => { const e = sum(v, (x) => x) * n / all; return { k, v: v[i], z: (v[i] - e) / Math.sqrt(e) }; }).filter((x) => x.z > 2).sort((a, b) => b.z - a.z).slice(0, 2));
};
// Hours in words that say more
const inLife = (h, i) => { const [n, w] = pick([[40, "full work weeks, without pay"], [8, "flights from London to New York"], [11.4, "times all the Lord of the Rings films, extended"], [2, "football matches, breaks included"]], i); return h / n < 2 ? "" : `<p>That is ${num(h / n)} ${w}</p>`; };
// The longest time between two drops, in hours bossed. Only when the member was bossing in every month of it, so a break is
// not a dry spell. The hours are known per month, so they are about right
function drySpell(C, u, D) {
  const m = Array.from({ length: 12 }, (_, i) => sum(u.rsns, (n) => C.A[womKey(n)]?.m?.[i] || 0)), end = Math.min(Date.now(), C.b), T = [...D].sort((a, b) => a.t - b.t);
  return T.map((x, i) => {
    const next = T[i + 1], b = next?.t ?? end, days = (b - x.t) / 864e5; let h = 0, on = days >= 14;
    for (let j = 0; j < 12; j++) { const s = Date.UTC(C.y, j, 1), e = Math.min(end, Date.UTC(C.y, j + 1, 1)), part = (Math.min(b, e) - Math.max(x.t, s)) / 864e5; if (part <= 0) continue; h += m[j] * part * 864e5 / (e - s); if (part >= 4 && m[j] < 8) on = false; }
    return { a: x.t, b, next, days, h, on };
  }).filter((x) => x.on && x.h >= 30).sort((a, b) => b.h - a.h)[0];
}
// Pictures on the slide with messages: { june: [files], own: { name: file } }. They are only on the server, not in git.
// Without that folder the slide has no picture
const WRAP_PICS = "wrapped-pics/", wrapPics = () => wrapPics.p ??= json(WRAP_PICS + "pics.json").catch(() => ({}));
const pick = (l, i) => l[Math.abs(i) % l.length];
// For most of the year at one raid
const WRAP_HOME = { theatre_of_blood: "Verzik's Stalker", chambers_of_xeric: "Olm's Stepchild", tombs_of_amascut: "The Tomb Raider", tombs_of_amascut_expert: "The Tomb Raider", the_fractured_archive: "The Archive Rat" };
// Titles for something special. h: hours bossed. s: 0 is the best of the clan, 1 the last one, or not in the list at all
const WRAP_ODD = [
  ({ hab }) => hab.silence?.n === 1 && ["The Chat Killer", `${num(hab.silence.v)} times the last message before an hour of silence`],
  ({ hab }) => hab.pinged?.n === 1 && ["Wanted, Dead or Online", `Pinged ${num(hab.pinged.v)} times by clan members`],
  ({ hab }) => hab.gz?.n === 1 && ["The Hype Machine", `Said gz ${num(hab.gz.v)} times`],
  ({ hab }) => hab.ffs?.n === 1 && ["Keyboard Smasher", `${num(hab.ffs.v)} times ffs`],
  ({ hab }) => hab.swear?.n === 1 && ["The Swear Jar", `${num(hab.swear.v)} messages with a swear word`],
  ({ hab }) => hab.streak?.n === 1 && ["Never Logs Off", `${num(hab.streak.v)} days in a row with a message`],
  ({ s, h }) => h >= 100 && s.ehb < .4 && s.loot > .6 && ["Dry as a Camel's Arse", `${num(h)} hours bossed and hardly a drop`],
  ({ s, v }) => s.messages < .2 && s.ehb > .7 && ["All Talk, No Kills", `${num(v.messages)} messages, ${num(v.ehb || 0)} hours bossed`],
  ({ s, v }) => s.voice < .2 && s.ehb > .7 && ["Just Here for the Gossip", `${num(v.voice)} hours in voice, ${num(v.ehb || 0)} hours bossed`],
  ({ s, v }) => s.ehb < .2 && s.messages > .6 && s.voice > .6 && ["Silent but Deadly", `${num(v.ehb)} hours bossed, ${plural(v.messages || 0, "message")}`],
  ({ rode, v }) => rode > 4 && rode > (v.carries || 0) && ["Professional Backpack", `Carried through ${rode} diary times`],
  ({ boss, h }) => boss && h >= 100 && boss[1] > h * .75 && [WRAP_HOME[boss[2]] || "One-Trick Pony", `${num(boss[1])} of ${num(h)} hours at ${boss[0]}`],
  ({ mate }) => mate && mate[1] > 9 && mate[1] > mate[2] * .6 && ["Joined at the Hip", `${mate[1]} of ${mate[2]} drops and PBs with ${mate[0]}`],
  ({ talk }) => talk && talk.v >= 20 && talk.x >= 4 && [`Professor of ${TALK[talk.k][0].replace(/^The /, "the ")}`, `${num(talk.v)} messages about it, ${num(talk.x)} times the clan average`],
];
function wrapType(C, name, o = {}) {
  const all = Object.keys(WRAP_TYPES).map((k) => ({ k, ...wrapPlace(C, k, name) })), l = all.filter((x) => x.v).map((x) => ({ ...x, s: (x.n - 1) / x.of })).sort((a, b) => a.s - b.s || b.of - a.of);
  if (o.full) return { t: "The Diary Lunatic", x: `Beat every diary time there is, ${o.full} points` };
  const quiet = { t: pick(["The Ghost", "The Mystery", "The Houseplant", "Gone Fishing", "Milk Run Since January"], name.length), x: "A quiet year in the clan" };
  if (!l.length) return quiet;
  const [x0, ...T] = WRAP_TYPES[l[0].k];
  if (l[0].n === 1) return { t: T[0], x: `Number 1 of the clan in ${x0}` };
  const s = Object.fromEntries(all.map((x) => [x.k, x.v ? (x.n - 1) / x.of : 1])), v = Object.fromEntries(all.map((x) => [x.k, x.v]));
  for (const f of WRAP_ODD) { const r = f({ hab: {}, ...o, s, v, h: v.ehb || 0 }); if (r) return { t: r[0], x: r[1] }; }
  if (l[0].s >= .8) return quiet;
  const good = l.filter((x) => x.s < .2);
  if (good.length > 3) return { t: pick(["The All-rounder", "The Show-off", "Main Character Syndrome", "Teacher's Pet"], l[0].n), x: `In the top 20% of the clan in ${good.length} of ${all.length} things` };
  return { t: pick(T.slice(1), l[0].n), x: l[0].s < .5 ? `Place ${l[0].n} of ${l[0].of} in ${x0}` : `Best at: ${x0}` };
}
// The boss with the most hours, from the years of all accounts: [name, hours, metric]
const topBoss = (year) => { const o = {}; for (const { d } of year) for (const m in d.b) o[m] = (o[m] || 0) + d.b[m][1]; const [m, h] = Object.entries(o).sort((a, b) => b[1] - a[1])[0] || []; return m && [bossName(m), h, m]; };
// All diary points there are, when a member had every time of the diary at its highest tier before the end of the year. Otherwise 0
const diaryDone = (C, times, name) => {
  const B = Object.fromEntries(bestPbs(C.P.filter((p) => p.t < C.b), name).map((p) => [p.b + "|" + p.n, p.s]));
  return times.length && times.every((d) => tierOf(times, d.name, +d.scale, B[d.name + "|" + d.scale] ?? Infinity) >= d.maxDifficulty) ? sum(times, (d) => TIER_POINTS[d.maxDifficulty - 1] || 0) : 0;
};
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

/* ---------- Two members ---------- */
const VERSUS = { ehb: "hours bossed", points: "clan points", loot: "in drops", drops: "drops", pbs: "new PBs", carries: "diary carries", messages: "messages", voice: "hours in voice" };
const vsNum = (k, v = 0) => k === "loot" && v ? gp(v * 1e6) : num(v);
// Who is better in what: [list, number of a, number of b]
const versus = (C, a, b) => Object.keys(VERSUS).map((k) => [k, C.L[k]?.[a] || 0, C.L[k]?.[b] || 0]).filter(([, x, y]) => x >= .5 || y >= .5);
// Everything two members did together in a year
function duoOf(C, a, b) {
  const both = (x) => [a, b].every((n) => x.who.some((w) => nameOf(w) === n)), D = C.D.filter(both).sort((x, y) => y.v - x.v), runs = C.runs.filter(both), B = pbBoards(C.P);
  // Their best place in the hiscores with a time of this year
  const fast = Object.values(B).map((l) => { const i = l.findIndex(both); return { n: i + 1, of: l.length, p: l[i] }; }).filter((x) => x.p && C.inY(x.p)).sort((x, y) => x.n - y.n || y.of - x.of)[0];
  const ride = (x, y) => C.carry.filter((r) => r.to[x]?.includes(y)).length, team = (e, n) => e.players.find((p) => nameOf(p.name) === n)?.team;
  const met = C.E.map((e) => ({ e, a: team(e, a), b: team(e, b) })).filter((x) => x.a && x.b);
  return { a, b, D, runs, n: D.length + runs.length, worth: sum(D, (d) => d.v), fast, rides: [[a, b, ride(a, b)], [b, a, ride(b, a)]].filter((r) => r[2]).sort((x, y) => y[2] - x[2]), carry: C.carry.filter((r) => r.by[a] && r.by[b]).length, same: met.filter((x) => x.a === x.b).map((x) => x.e), other: met.filter((x) => x.a !== x.b).map((x) => x.e), vs: versus(C, a, b) };
}
// The title of two members, the first one that fits
function duoType({ n, D, runs, worth, rides: [r], same, other }) {
  const all = n === 1 ? "One drop or PB together" : `${num(n)} drops and PBs together`;
  if (r?.[2] > 2) return ["Driver and Luggage", `${r[0]} carried ${r[1]} through ${r[2]} diary times`];
  if (n >= 30) return ["Old Married Couple", all];
  if (worth >= 3000) return ["Partners in Loot", `${gp(worth * 1e6)} in drops together`];
  if (runs.length > 2 && runs.length > D.length) return ["Fast and Spurious", `${runs.length} PBs together`];
  if (n >= 10) return ["Two Idiots, One Raid", all];
  if (n >= 4) return ["Partners in Grind", all];
  if (n > 1) return ["It's Complicated", all];
  if (n) return ["One-Hit Wonder", all];
  if (other.length > same.length) return ["Sworn Enemies", `On different teams in ${other[0].name}`];
  if (same.length) return ["Colleagues, Not Friends", `Same team in ${same[0].name}, no drop together`];
  return ["Total Strangers", "Never seen on the same drop"];
}
// The numbers on their picture. What they did together first, then who has more
function duoFacts(d) {
  const [r] = d.rides, l = [d.D.length && [num(d.D.length), d.D.length === 1 ? "drop together" : "drops together"], d.worth && [gp(d.worth * 1e6), "worth together"], d.runs.length && [num(d.runs.length), d.runs.length === 1 ? "PB together" : "PBs together"],
    d.fast && [pbTime(d.fast.p.s).replace(/\.\d+$/, ""), pbInfo(d.fast.p.b).n], r && [num(r[2]), `${r[2] === 1 ? "carry" : "carries"} by ${r[0]}`], d.carry && [num(d.carry), "carries as a team"]].filter(Boolean);
  return [...l, ...d.vs.map(([k, x, y]) => [`${vsNum(k, x)} v ${vsNum(k, y)}`, VERSUS[k]])].slice(0, 6);
}
// A search field for a member. to: name => link
function finder(q, to, not) {
  const fl = q.nextElementSibling;
  q.oninput = q.onfocus = () => { const s = q.value.toLowerCase().trim(), l = USERS.filter((u) => u.displayName !== not && [u.displayName, ...u.rsns].some((r) => r.toLowerCase().includes(s))).sort((a, b) => b.displayName.toLowerCase().startsWith(s) - a.displayName.toLowerCase().startsWith(s) || a.displayName.localeCompare(b.displayName)).slice(0, 8); fl.hidden = !s; fl.innerHTML = l.map((u) => `<a href="${to(u.displayName)}">${esc(u.displayName)}<span>${esc(cap(u.rank_name))}</span></a>`).join("") || '<p class="note">Nobody found</p>'; };
  q.onkeydown = (e) => { if (e.key === "Enter") $("a", fl)?.click(); };
}

/* ---------- The mountain of ranks ---------- */
// Where the climb of a year started, and the steps to a rank that was not reached before. That counts from the first rank of the year. Without a new
// highest rank it is the best climb after a drop: on 1 May 2026 everybody got a new rank, often a lower one
function yearClimb(steps, now, name) {
  const all = steps.length && steps.at(-1).b !== now ? [...steps, { b: now, to: name(now) }] : steps; // a change that the bot did not save has no date
  const from = (i) => { let high = i < 0 ? all[0]?.a : all[i].b; const base = high; return { base, i, ups: all.slice(i + 1).filter((c) => c.b > high && (high = c.b)), rise: high - base }; };
  if (!all.length) return { base: { b: now, to: name(now), say: "All year" }, ups: [] };
  const first = from(-1); if (first.ups.length) return { base: { b: first.base, to: name(first.base) || all[0].was, say: "Start" }, ups: first.ups };
  const best = all.map((c, i) => from(i)).filter((x) => x.ups.length).sort((x, y) => y.rise - x.rise || y.i - x.i)[0], c = best ? all[best.i] : all.at(-1);
  return { base: { ...c, back: !!best, say: c.t ? (best ? "" : "Since ") + dayMonth(c.t) : "" }, ups: best?.ups || [] };
}
const dayMonth = (t) => date(t).replace(/ \d{4}$/, "");
// The trail goes up from rank to rank, left and right in turn. base: where the climb started, ups: the ranks reached this year, now: the rank at the end of it
function climb(ranks, n, base, ups, now) {
  const ids = ranks.map((r) => r.id).sort((a, b) => a - b), N = ids.length - 1, W = 400, H = 440, R = rng(7), start = base.b, end = Math.max(start, ups.at(-1)?.b || 0);
  const at = (id) => { const i = Math.max(0, ids.indexOf(id)), k = i / N; return [W * (.5 + (i === N ? 0 : (i % 2 ? 1 : -1) * (.23 - .19 * k))), 412 - 312 * k]; };
  // The rock: five points per row, from the summit down. The left side gets the light, and the top has snow
  const P = Array.from({ length: 9 }, (_, j) => { const k = j / 8, w = k ** .85 * 196, y = 84 + k * (H - 80); return [-1, -.5, 0, .5, 1].map((x) => [W / 2 + x * w + (j && x ? (R() - .5) * 22 : j * (R() - .5) * 5), y + (j ? (R() - .5) * 16 : 0)]); });
  let rock = ""; const tri = (a, b, c, i, j) => { const col = mix(mix(...(i < 2 ? ["#2a7f98", "#8fdcec"] : ["#0d3145", "#1f6780"]), R() * .55 + (i % 2 ? 0 : .12)), "#f2fdff", j < 2 ? .8 : j === 2 && R() > .5 ? .55 : 0); rock += `<path d="M${[a, b, c].map((p) => p.map((v) => v.toFixed(1)).join(" ")).join("L")}z" fill="${col}" stroke="${col}"/>`; };
  for (let j = 0; j < 8; j++) for (let i = 0; i < 4; i++) { const [a, b, c, d] = [P[j][i], P[j][i + 1], P[j + 1][i + 1], P[j + 1][i]]; if ((i + j) % 2) { tri(a, b, d, i, j); tri(b, c, d, i, j); } else { tri(a, b, c, i, j); tri(a, c, d, i, j); } }
  const line = (a, b, c) => { const l = ids.filter((i) => i >= a && i <= b); return l.length > 1 ? `<path class="${c}" pathLength="1" d="M${l.map((i) => at(i).map((v) => v.toFixed(1)).join(" ")).join("L")}"/>` : ""; };
  const pos = (id) => `left:${(at(id)[0] / W * 100).toFixed(1)}%;top:${(at(id)[1] / H * 100).toFixed(1)}%`, side = (id) => ids.indexOf(id) % 2 ? "r" : "l";
  const stops = [base, ...ups], on = (id) => stops.some((c) => c.b === id);
  // The photo stands on its rank. When that covers the name two ranks higher, it goes to the middle of the point or next to it
  const me = end === ids[N] && now === end ? "top" : !on(ids[ids.indexOf(now) + 2]) ? "" : on(now) ? "by " + side(now) : "mid";
  return `<div class="cl"><svg viewBox="0 0 ${W} ${H}" aria-hidden="true">${rock}${line(end, ids[N], "cl-0")}${line(ids[0], start, "cl-1")}${line(start, end, "cl-2")}${ids.map((i) => { const [x, y] = at(i); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4" class="${i <= end ? "on" : ""}"/>`; }).join("")}</svg>
    <ol>${stops.map((c, i) => `<li class="${side(c.b)}" style="${pos(c.b)};--d:${(i * .28 + .3).toFixed(2)}s">${rankIcon(c.to)}<span><b>${esc(cap(c.to))}</b><small>${c.say || (c.t ? dayMonth(c.t) : "")}</small></span></li>`).join("")}</ol>
    <div class="cl-me ${me}" style="${pos(ids.includes(now) ? now : ids[0])};--d:${(stops.length * .28 + .3).toFixed(2)}s">${ava(n)}</div></div>`;
}

/* ---------- The slides of a member ---------- */
const big = (v, unit) => `<p class="wr-n"><b data-up>${v}</b><span>${unit}</span></p>`;
const best = (l) => l.indexOf(Math.max(...l));
// Twelve months or 24 hours next to each other, with the highest one in colour
const columns = (l, names, say, every = 1) => { const mx = Math.max(...l) || 1, i = best(l); return `<div class="wr-c" role="img" aria-label="${esc(say)}" style="--n:${l.length}">${l.map((v, k) => `<div class="${k === i ? "on" : ""}"><i style="height:${v / mx * 100}%"></i><span>${k % every ? "" : names[k]}</span></div>`).join("")}</div>`; };
const monthBars = (l, unit) => columns(l, MONTHS.map((m) => m[0]), `Per month: ${l.map((v, i) => `${MONTHS[i]} ${num(v)}`).join(", ")} ${unit}`) + `<p>Busiest month: ${MONTHS[best(l)]}, ${num(Math.max(...l))} ${unit}</p>`;
// other: the member for the card of two, when it is not the one they did the most with
async function wrapSlides(u, C, other) {
  const n = u.displayName, k = normName(n), S = [], is = (w) => normName(nameOf(w)) === k, mine = (x) => x.who.some(is), at = (key) => wrapPlace(C, key, n), slide = (id, html, o = {}) => S.push({ id, html, ...o });
  // Without the clan's server the lists only have the accounts in the WiseOldMan group. Then the number of a member still has all their accounts, when WiseOldMan answers in time
  const late = new Promise((ok) => setTimeout(ok, 5000, []));
  const [R0, times, got, log, year] = await Promise.all([api("/ranks", 60).then(rows).catch(() => []), api("/diarytimes", 60).catch(() => []), dropRows(u, memberDrops(C.all.filter(C.inY), n)).catch(() => []), rankLog().catch(() => []), Promise.race([wrapYear(u, C).catch(() => []), late])]);
  const D = C.D.filter(mine).sort((a, b) => b.v - a.v), runs = pbRuns(C.P, n).filter((p) => p.pb && C.inY(p)), ran = C.runs.filter(mine), mates = {};
  for (const x of [...D, ...ran]) for (const w of new Set(x.who.map(nameOf))) if (!is(w) && userOf(w)) mates[w] = (mates[w] || 0) + 1;
  const M = Object.entries(mates).sort((a, b) => b[1] - a[1]), ranks = R0.filter((r) => r.id > 0), full = diaryDone(C, times, n), talk = talkOf(C, n), hab = Object.fromEntries(Object.keys(HABITS).map((k) => [k, at("h." + k)])), type = wrapType(C, n, { full, hab, talk: talk[0], mate: M[0] && [...M[0], D.length + ran.length], boss: topBoss(year), rode: C.carry.filter((r) => r.who.includes(n)).length });
  slide("start", `<p class="lead">Sanity Wrapped ${C.y}</p><h1 class="huge fit">${esc(n)}</h1><p class="wr-t">${rankIcon(u.rank_name)}${esc(cap(u.rank_name))}, in the clan since ${date(Date.parse(u.joinDate))}</p>${C.over ? "" : `<p class="mu">${C.y} is not over yet. These are the numbers until today.</p>`}`, { side: `<div class="model" ${u.rsns.length ? `data-model="${esc(u.rsns.join("|"))}"` : ""}><p class="model-note">Loading character</p><button class="model-pause" hidden></button></div>` });

  const own = sum(year, (x) => x.d.h), h = own >= .5 ? { ...at("ehb"), v: Math.max(own, at("ehb")?.v || 0) } : at("ehb");
  if (h) {
    slide("hours", `<h2>Hours bossed</h2>${big(num(h.v), h.v >= 48 ? `hours, or ${dec(h.v / 24)} days without a break` : "hours")}${placeText(h)}${inLife(h.v, n.length)}`, { side: '<div data-later></div><p class="mu">Efficient hours (EHB) from WiseOldMan</p>', later: () => wrapMonths(u, C).then((l) => Math.max(...l) >= 1 ? monthBars(l, "hours") : "") });
    slide("boss", '<h2>Favourite boss</h2><div data-later></div>', { later: () => wrapBosses(u, C).then((l) => {
      if (!l.length) return '<p class="wr-t">No kills were counted.</p>';
      const [f, ...r] = l, mx = f.h || 1; return `${bossM(f.m, 900, "boss")}<p class="wr-w">${esc(bossName(f.m))}</p>${big(num(f.kc), `kills in ${num(f.h)} hours`)}${r.length ? `<ol class="wr-l">${r.slice(0, 3).map((b) => `<li>${ico(bossIcon(b.m))}<span>${esc(bossName(b.m))}</span><b>${num(b.kc)}</b><i style="width:${b.h / mx * 100}%"></i></li>`).join("")}</ol>` : ""}<p>${l.length} different ${l.length === 1 ? "boss" : "bosses"} in ${C.y}</p>`;
    }) });
  }
  const d = at("drops");
  if (d) {
    const again = () => Object.values(items).sort((a, b) => b.c - a.c || b.v - a.v)[0];
    const loot = at("loot"), clan = at("clan"), days = {}; for (const x of D) (days[new Date(x.t).toDateString()] ??= []).push(x);
    const items = {}; for (const x of D) { const i = itemId(x.notes); if (i) { const e = items[i] ??= { x, c: 0, v: 0 }; e.c++; e.v += x.v; } }
    const lucky = Object.values(days).sort((a, b) => b.length - a.length)[0];
    slide("drops", `<h2>Drops</h2>${big(num(d.v), `${d.v === 1 ? "drop" : "drops"}${loot ? `, worth ${gp(loot.v * 1e6)}${D.some((x) => x.who.length > 1) ? " before the split" : ""}` : ""}`)}${placeText(loot || d, loot ? ", by value" : "")}${clan ? `<p>${clan.v === d.v ? "All of them" : num(clan.v)} together with clan members</p>` : ""}${lucky.length > 2 ? `<p>Best day: ${date(lucky[0].t)}, with ${lucky.length} drops</p>` : ""}${again()?.c > 4 ? `<p>Again and again: ${esc(dropName(again().x))}, ${again().c} times</p>` : ""}`,
      { side: `<ul class="wr-i">${Object.values(items).sort((a, b) => b.v - a.v).slice(0, 12).map(({ x, c, v }) => `<li data-tip="${c > 1 ? c + "x " : ""}${esc(dropName(x))}${v ? ", " + gp(v * 1e6) + (c > 1 ? " together" : "") : ""}">${v ? `<span>${gp(v * 1e6)}</span>` : ""}${ico(itemId(x.notes), dropName(x))}${c > 1 ? `<b>${c}x</b>` : ""}</li>`).join("")}</ul>` });
    if (D[0].v > 0) { const w = D[0].who.filter((x) => !is(x)); slide("best", `<h2>Best drop</h2><p class="wr-w">${esc(dropName(D[0]))}</p>${big(gp(D[0].v * 1e6), `on ${date(D[0].t)}`)}${w.length ? `<p>With ${names(w)}</p>` : ""}`, { side: `<div class="wr-big">${ico(itemId(D[0].notes))}</div>` }); }
  }
  const dry = d && drySpell(C, u, D);
  if (dry) slide("dry", `<h2>Longest dry spell</h2>${big(num(dry.days), dry.next ? "days without a drop" : "days without a drop, and counting")}<p>${dry.next ? `${date(dry.a)} to ${date(dry.b)}` : `Since ${date(dry.a)}`}, with about ${num(dry.h)} hours bossed</p>${dry.days > 60 ? "<p>That unlucky, or did you forget to post them?</p>" : dry.next ? "" : "<p>Have you tried being lucky?</p>"}`, dry.next && itemId(dry.next.notes) ? { side: `<p class="lead">Ended by ${esc(dropName(dry.next))}</p><div class="wr-big">${ico(itemId(dry.next.notes))}</div>` } : {});
  const pets = got.filter((r) => r.pet && C.inY(r));
  if (pets.length) slide("pets", `<h2>Pets</h2>${big(num(pets.length), pets.length === 1 ? "new pet" : "new pets")}<p>${pets.slice(0, 6).map((r) => esc(cap1(r.item))).join(", ")}${pets.length > 6 ? ` and ${pets.length - 6} more` : ""}</p>`, { side: `<ul class="wr-i few">${pets.slice(0, 6).map((r) => `<li data-tip="${esc(r.item)}">${ico(r.icon, r.item)}</li>`).join("")}</ul>` });
  const p = at("points"), changes = log.filter((c) => c.n === n), steps = rankSteps(log, n).filter((c) => C.inY(c));
  const now = changes.findLast((c) => c.t >= C.b)?.a ?? +u.rankId, { base, ups } = yearClimb(steps, now, (id) => ranks.find((r) => r.id === id)?.name || "");
  if (p || ups.length || full) {
    const top = ups.at(-1), tier = Math.max(0, ...C.diary.filter((x) => is(x.n)).map((x) => TIERS.findIndex((t) => new RegExp(`^${t} diary completion`, "i").test(x.note)) + 1 || +/^diary tier (\d)/i.exec(x.note)?.[1] || 0)), name = (id) => esc(cap(ranks.find((r) => r.id === id)?.name || "")), last = Math.max(...ranks.map((r) => r.id));
    const lone = full && USERS.filter((x) => diaryDone(C, times, x.displayName)).length === 1, first = top?.b === last && log.findLast((c) => c.b === last)?.n === n;
    const say = [
      top?.b === last && `<p class="wr-g">${rankIcon(top.to)}<span><b>${name(last)}. The top of the mountain.</b> ${first ? "The first one ever up here, and" : "The air is thin up here, and"} there is nothing left to climb.</span></p>`,
      full && `<p class="wr-g">${tierIcon(5)}<span><b>Diary completionist.</b> Every time in the diary beaten, ${full} of ${full} points.${lone ? " The only one in the clan. Please go outside." : ""}</span></p>`,
      top && top.b !== last && `<p>From ${esc(cap(base.to))} ${base.back ? "back up " : ""}to ${name(top.b)}${ups.length > 1 ? `, ${ups.length} ranks up` : ""}${ups.length > 3 ? ". Skipped every tea break" : ""}</p>`,
      top && now < top.b && name(now) && `<p>${C.over ? "Ended the year" : "Now"} at ${name(now)}${steps.some((c) => c.t > top.t && c.b < c.a && Math.abs(c.t - RANKS_NEW) < 864e5) ? ", because of the new ranks of 1 May" : ""}</p>`,
      !top && (now === last ? `<p>Still on top of the mountain, enjoying the view</p>` : now > 0 && name(now) && `<p>No climb this year, just a very long picnic at ${name(now)}</p>`),
      !full && tier > 0 && `<p>Claimed the ${TIERS[tier - 1]} diary tier</p>`,
    ];
    slide("points", `<h2>Clan points</h2>${p ? big(num(p.v), `points, ${num(+u.points || 0)} in total`) + placeText(p) : ""}${say.filter(Boolean).join("")}`, ranks.length && now > 0 ? { side: climb(ranks, n, base, ups, now) } : {});
  }
  const q = at("pbs");
  if (q) {
    const won = C.rec.filter((x) => mine(x.q)), faster = runs.filter((x) => x.d).sort((a, b) => a.d / (a.s - a.d) - b.d / (b.s - b.d))[0], B = pbBoards(C.P), i = (x) => pbInfo(x.b);
    const top = Object.keys(B).map((key) => ({ key, x: pbPlace(B[key], n) })).filter((x) => x.x && C.inY(x.x.p)).sort((a, b) => a.x.n - b.x.n || b.x.of - a.x.of).slice(0, 5);
    slide("pbs", `<h2>Personal bests</h2>${big(num(q.v), q.v === 1 ? "new PB" : "new PBs")}${placeText(q)}${won.length ? `<p class="wr-t">${plural(won.length, "clan record")} broken</p>` : ""}${faster ? `<p>Biggest step: ${esc(i(faster).n)}, ${size(faster.n).toLowerCase()}. ${pbTime(-faster.d)} faster, to ${pbTime(faster.s)}</p>` : ""}`,
      { side: top.length ? `<p class="lead">Best places in the hiscores</p><ol class="wr-l">${top.map(({ x }) => `<li>${ico(bossIcon(i(x.p).m))}<span>${esc(i(x.p).n)}, ${size(x.p.n).toLowerCase()}<small>${pbTime(x.p.s)}</small></span><b>${x.n}<small> of ${x.of}</small></b></li>`).join("")}</ol>` : "" });
  }
  const y = at("carries");
  if (y) {
    const R = C.carry.filter((r) => r.by[n]), known = R.filter((r) => r.to[n]?.length), out = R.filter((r) => r.p && !r.to[n]?.length).length, W = {}, B = {}; for (const r of known) { B[r.p.b] = (B[r.p.b] || 0) + 1; for (const w of r.to[n]) W[w] = (W[w] || 0) + 1; }
    const most = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]), l = most(W);
    slide("carry", `<h2>Diary carries</h2>${big(num(y.v), y.v === 1 ? "carry" : "carries")}${placeText(y)}<p>${num(sum(R, (r) => r.by[n]))} clan points for a sore back</p>${known.length > 2 ? `<p>Usually at ${esc(pbInfo(most(B)[0][0]).n)}</p>` : ""}`,
      { side: l.length ? `<p class="lead">Heaviest backpacks</p><ol class="wr-m">${l.slice(0, 5).map(([w, v]) => `<li>${ava(w)}<b>${who(w)}</b><span>${num(v)}</span></li>`).join("")}</ol>${known.length < R.length ? `<p class="mu">Who was carried is known for ${known.length} of the ${R.length} carries${out ? `. ${out} ${out === 1 ? "was" : "were"} for somebody outside the clan` : ""}</p>` : ""}` : "" });
  }
  if (M.length) slide("team", `<h2>Partner in crime</h2><p class="wr-w fit">${who(M[0][0])}</p>${big(num(M[0][1]), M[0][1] === 1 ? "drop or PB together" : "drops and PBs together")}<p>${M.length === 1 ? "The only clan member" : `One of ${M.length} clan members`} on the same drop or PB</p>`, { side: `<ol class="wr-m">${M.slice(0, 5).map(([w, v]) => `<li>${ava(w)}<b>${who(w)}</b><span>${num(v)}</span></li>`).join("")}</ol>` });
  const mate = other || (M[0] && userOf(M[0][0]));
  if (mate) {
    const w = mate.displayName, d = duoOf(C, n, w), [t, x] = duoType(d), b = d.D[0], link = `${wrapLink(n, C.y)}/with/${enc(w)}`, l = (e) => e.map((v) => esc(v.name)).join(" and ");
    const say = [
      d.D.length && `${plural(d.D.length, "drop")} together${d.worth ? `, worth ${gp(d.worth * 1e6)}` : ""}${b.v > 0 && d.D.length > 1 ? `. The best: ${esc(dropName(b))}, ${gp(b.v * 1e6)}` : ""}`,
      d.runs.length && `${plural(d.runs.length, "PB")} together`,
      d.fast && `${esc(pbInfo(d.fast.p.b).n)}, ${size(d.fast.p.n).toLowerCase()}, in ${pbTime(d.fast.p.s)}. Place ${d.fast.n} of ${d.fast.of} in the hiscores`,
      ...d.rides.map(([p, q, c]) => `${esc(p)} carried ${esc(q)} through ${plural(c, "diary time")}`),
      d.same.length && `Same team in ${l(d.same)}`, d.other.length && `Against each other in ${l(d.other)}`,
    ].filter(Boolean).slice(0, 5);
    slide("duo", `<p class="lead">${esc(n)} and ${esc(w)}</p><h2 class="huge wr-type">${t}</h2>${(say.length ? say : [x]).map((v) => `<p>${v}</p>`).join("")}<div class="row"><button class="btn" data-copy>Copy link</button><button class="btn ghost" data-pic="copy" hidden>Copy picture</button><button class="btn ghost" data-pic="save">Save picture</button></div><p class="wr-ok" role="status"></p><div class="find wr-f"><label for="wr-with">Make one with somebody else</label><input id="wr-with" type="search" placeholder="Name of a member" autocomplete="off"><div class="find-list" hidden></div></div>`, { side: WRAP_CANVAS, link, pick: (q) => finder(q, (v) => `${wrapLink(n, C.y)}/with/${enc(v)}`, n), card: { duo: d, C, type: { t, x }, facts: duoFacts(d), name: `${n} ${w}` } });
  }
  const won = (await winners().catch(() => [])).filter((w) => String(w.d).includes(C.y) && new Set([n, ...u.rsns].map(hofKey)).size && w.who.some((x) => [n, ...u.rsns].some((r) => hofKey(r) === hofKey(x))));
  const played = C.E.map((e) => { const x = e.players.find((r) => normName(r.name) === k), l = e.players.filter((r) => r.in || r === x), t = x && e.teams.find((r) => r.id === x.team); return t && { e, x, t, place: e.teams.indexOf(t) + 1, mvp: l.indexOf(x) + 1, of: l.length }; }).filter(Boolean).sort((a, b) => a.place - b.place || a.mvp / a.of - b.mvp / b.of);
  if (played.length || won.length) {
    const f = played[0]; slide("events", `<h2>Events</h2>${won.length ? big(num(won.length), won.length === 1 ? `event won: ${esc(won[0].n)}` : "events won") : big(f.place + (["st", "nd", "rd"][f.place - 1] || "th"), `place with ${esc(f.t.name)}, ${esc(f.e.name)}`)}${f ? `<p>${dec(sum(played, (x) => x.x.pts))} tile points and ${plural(sum(played, (x) => x.x.drops), "drop")} for the team</p>` : ""}`,
      { side: played.length ? `<ol class="wr-l">${played.map((x) => `<li>${bossIcon(snake(EVENT_BOSS[x.e.id])) ? ico(bossIcon(snake(EVENT_BOSS[x.e.id]))) : ico(null)}<span>${esc(x.e.name)}<small>${esc(x.t.name)}${x.mvp <= x.of / 2 ? `, MVP place ${x.mvp} of ${x.of}` : `, ${plural(x.x.drops, "drop")}`}</small></span><b>${x.place}<small> of ${x.e.teams.length}</small></b></li>`).join("")}</ol>` : "" });
  }
  const daysIn = Math.max(1, (Math.min(Date.now(), C.b) - Math.max(C.a, Date.parse(u.joinDate) || 0)) / 864e5);
  const m = at("messages"), june = C.y === 2026 && m && best(C.per.messages[n]) === 5 && C.per.messages[n][5] > 100, pics = m ? await wrapPics() : {}, solo = pics.own?.[n], pic = solo || (june && pick(pics.june || [], Math.random() * 1e6 | 0));
  if (m) slide("messages", `<h2>Messages in Discord</h2>${big(num(m.v), m.v === 1 ? "message" : "messages")}${placeText(m)}${m.v / daysIn >= 1 ? `<p>${num(m.v / daysIn)} every day</p>` : ""}${june ? `<p>June was the busiest month. Probably hatewatching Deadman: All Stars</p>` : ""}${pic ? `<img class="wr-pic" src="${WRAP_PICS + enc(pic)}" alt="" onerror="this.remove()">` : ""}${solo ? `<p class="mu">Only ${esc(n)} gets this one</p>` : ""}`, { side: monthBars(C.per.messages[n], "messages") });
  const f1 = talk.find((x) => x.v >= 8 && x.x >= 1.5);
  if (f1) {
    const l = [...talk].sort((a, b) => b.v - a.v).slice(0, 6), rank = Object.values(C.chat.people).filter((p) => (p.w[f1.k] || 0) > f1.v).length + 1;
    slide("talk", `<h2>Can't shut up about</h2><p class="wr-w">${TALK[f1.k][0]}</p>${big(num(f1.v), `messages, ${f1.x < 10 ? dec(f1.x) : num(f1.x)} times the clan average`)}${rank === 1 ? "<p>Number 1 in the clan</p>" : ""}<p>${TALK[f1.k][1]}</p>`,
      { side: l.length > 1 ? `<p class="lead">Most messages about</p><ol class="wr-l no">${l.map((x) => `<li><span>${TALK[x.k][0]}</span><b>${num(x.v)}</b><i style="width:${x.v / l[0].v * 100}%"></i></li>`).join("")}</ol>` : "" });
  }
  const pz = Object.entries(C.chat?.people[n]?.p || {}).filter(([k]) => PUZZLES[k]).sort((a, b) => b[1][0] - a[1][0]), pzn = sum(pz, (x) => x[1][0]);
  if (pzn > 2) {
    const first = pz.find(([k]) => at("p." + k)?.n === 1 && at("p." + k).of > 2);
    slide("puzzles", `<h2>Daily puzzles</h2>${big(num(pzn), "results posted")}${first ? `<p class="wr-t">Number 1 of the clan in ${PUZZLES[first[0]]}</p>` : ""}<p>Mostly ${PUZZLES[pz[0][0]]}</p>`,
      { side: `<ol class="wr-l no">${pz.map(([k, [c, top, avg]]) => { const x = at("p." + k); return `<li><span>${PUZZLES[k]}<small>${c === 1 ? "Once" : `${c} times`}, best ${num(top)}${c > 1 && k !== "rngdle" ? `, average ${num(avg)}` : ""}</small></span>${x ? `<b>${x.n}<small> of ${x.of}</small></b>` : ""}</li>`; }).join("")}</ol><p class="mu">Places by average, from ${PUZZLE_MIN} results. RNGdle by the best one, it is all luck anyway</p>` });
  }
  const hb = Object.keys(HABITS).map((k) => ({ k, ...hab[k] })).filter((x) => x.v >= HABITS[x.k][0]).sort((a, b) => a.n / a.of - b.n / b.of);
  if (hb.length) {
    const every = hab.streak?.v >= Math.floor((Math.min(Date.now(), C.b) - C.a) / 864e5);
    slide("habits", `<h2>Habits in the chat</h2>${big(num(hb[0].v), HABITS[hb[0].k][1])}${placeText(hb[0])}${every ? `<p class="wr-t">Wrote something every single day of ${C.y}</p>` : ""}`,
      { side: hb.length > 1 ? `<ol class="wr-l no">${hb.slice(1).map((x) => `<li><span>${num(x.v)} ${HABITS[x.k][1]}</span><b>${x.n}<small> of ${x.of}</small></b></li>`).join("")}</ol>` : "" });
  }
  const [mute, screen, inVc] = C.mic[n] || [0, 0, 0], quiet = mute >= 10 && mute / inVc >= .2;
  const v = at("voice"); if (v && v.v >= 1) slide("voice", `<h2>In voice</h2>${big(num(v.v), v.v >= 48 ? `hours, or ${dec(v.v / 24)} days in a row` : "hours")}${placeText(v)}${quiet ? `<p>Muted for ${num(mute)} hours, ${num(mute / inVc * 100)}% of the time${mute / inVc > .6 ? ". Great listener" : ""}</p>` : ""}${screen >= 10 ? `<p>${num(screen)} hours of screen sharing${screen >= 200 ? ". Basically a TV channel" : ""}</p>` : ""}`, { side: monthBars(C.per.voice[n], "hours") });
  const T = [...D, ...runs].map((x) => new Date(x.t));
  if (T.length > 4) {
    const H = Array(24).fill(0), W = Array(7).fill(0); for (const t of T) { H[t.getHours()]++; W[t.getDay()]++; }
    const i = best(H), hh = (x) => String(x % 24).padStart(2, "0") + ":00";
    slide("time", `<h2>Best time to play</h2><p class="wr-n"><b>${hh(i)}</b><span>to ${hh(i + 1)}</span></p><p>${H[i]} drops and PBs in this hour</p><p>Best day of the week: ${["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][best(W)]}</p>`, { side: columns(H, H.map((_, x) => String(x)), `Drops and PBs per hour of the day: ${H.map((x, j) => `${hh(j)} ${x}`).join(", ")}`, 3) + '<p class="mu">When drops and PBs were submitted, in your own time zone</p>' });
  }
  const facts = [h && [num(h.v), "hours bossed"], loot(at("loot")), d && [num(d.v), d.v === 1 ? "drop" : "drops"], q && [num(q.v), q.v === 1 ? "new PB" : "new PBs"], y?.v > 4 && [num(y.v), "diary carries"], m && [num(m.v), "messages"], v && v.v >= 1 && [num(v.v), "hours in voice"], p && [num(p.v), "clan points"]].filter(Boolean).slice(0, 6);
  slide("end", `<p class="lead">${esc(n)}, also known as</p><h2 class="huge wr-type">${type.t}</h2><p class="wr-t">${type.x}</p><div class="row"><button class="btn" data-copy>Copy link</button><button class="btn ghost" data-pic="copy" hidden>Copy picture</button><button class="btn ghost" data-pic="save">Save picture</button></div><p class="wr-ok" role="status"></p><p><a href="#wrapped">The year of the clan</a></p>`, { side: WRAP_CANVAS, card: { n, C, type, facts, u, name: n } });
  return S;
}
const WRAP_CANVAS = '<canvas class="wr-card" width="1080" height="1350" role="img"></canvas>';
const loot = (x) => x && [gp(x.v * 1e6), "in drops"];

/* ---------- The picture to share ---------- */
const picOf = (src) => new Promise((ok) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
// What every picture has: the mountains, the year and the numbers. back draws behind the mountains, front before them
async function drawCard(cv, { y, seed, label, facts }, back, front) {
  const c = cv.getContext("2d"), W = cv.width, H = cv.height, dis = '"Big Shoulders Display", Impact, sans-serif', body = 'Barlow, "Segoe UI", sans-serif';
  cv.setAttribute("aria-label", `${label}. ${facts.map((f) => f.join(" ")).join(", ")}`);
  const svg = (s) => picOf("data:image/svg+xml," + enc(s.replace("<svg ", `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" `)));
  const [bg, fg] = await Promise.all([...scene("dawn", seed, W, H, .3).map(svg), ...['900 90px "Big Shoulders Display"', "600 34px Barlow"].map((f) => document.fonts.load(f).catch(() => {}))]);
  const text = (s, x, y1, px, font, col, max = W - x - 60) => { do { c.font = font(px); } while (c.measureText(s).width > max && (px -= 4) > 20); c.fillStyle = col; c.fillText(s, x, y1.call ? y1(px) : y1); };
  const D = (px) => `900 ${px}px ${dis}`, B = (px) => `600 ${px}px ${body}`, o = { c, W, H, text, D, B };
  c.fillStyle = "#050913"; c.fillRect(0, 0, W, H); if (bg) c.drawImage(bg, 0, 0, W, H);
  back?.(o); if (fg) c.drawImage(fg, 0, 0, W, H);
  text(`SANITY WRAPPED ${y}`, 60, 110, 46, D, "#a5f3fc"); front(o);
  c.fillStyle = "#050913d9"; c.fillRect(0, H - 430, W, 430);
  facts.forEach(([a, b], i) => { const x = 60 + i % 3 * 330, y1 = H - 310 + (i / 3 | 0) * 170; text(a, x, y1, 92, D, "#eefbff", 300); text(b, x, y1 + 44, 32, B, "#a9b8cd", 300); });
  text("sanityosrs.com", 60, H - 36, 32, B, "#22d3ee");
}
// The Discord picture of a member for on a card, null without one
const faceOf = async (n) => { const u = (await api("/discordProfileUrl", 60).catch(() => [])).find((x) => x.displayName === n)?.discordProfileImageUrl; return u ? picOf(u.replace(/([?&]size=)\d+/, "$1512")) : null; };
// In a circle, with the first letter of the name when there is no picture
function face({ c, D }, pic, n, x, y, r, ring, col) {
  c.fillStyle = col; c.beginPath(); c.arc(x, y, r + ring, 0, 7); c.fill(); c.save(); c.beginPath(); c.arc(x, y, r, 0, 7); c.clip(); c.fillStyle = "#15233a"; c.fillRect(x - r, y - r, 2 * r, 2 * r);
  if (pic) c.drawImage(pic, x - r, y - r, 2 * r, 2 * r); else { c.textAlign = "center"; c.font = D(r * 1.15); c.fillStyle = "#a5f3fc"; c.fillText([...n][0].toUpperCase(), x, y + r * .41); }
  c.restore();
}
const cardTitle = (o, name, { t, x }, pic) => {
  const { text, D, B } = o;
  if (pic) { face(o, pic, name, 129, 196, 64, 5, "#22d3ee"); text(name, 224, (px) => 196 + px * .36, 150, D, "#eefbff"); } else text(name, 60, 250, 150, D, "#eefbff");
  text(t, 60, 345, 84, D, "#fbbf24"); text(x, 60, 398, 34, B, "#e9f1fa");
};
async function wrapCard(cv, { n, C, type, facts, u }) {
  const me = faceOf(n), top = await wrapBosses(u, C).catch(() => []), art1 = top.find((b) => BOSS_ART[b.m]), pic = art1 && await picOf(art(BOSS_ART[art1.m].replace(/ /g, "_") + ".png", 700));
  const own = await me;
  await drawCard(cv, { y: C.y, seed: n.length + 2, label: `${n}, Sanity Wrapped ${C.y}. ${type.t}`, facts }, ({ c, W }) => {
    if (pic) { const k = Math.min(620 / pic.width, 620 / pic.height); c.drawImage(pic, W - pic.width * k - 30, 640 - pic.height * k / 2, pic.width * k, pic.height * k); }
  }, (o) => cardTitle(o, n, type, own));
}
// Two members: their Discord pictures next to each other, with the best drop they had together
async function duoCard(cv, { duo: { a, b, D }, C, type, facts }) {
  const id = D[0]?.v > 0 && itemId(D[0].notes);
  const [pa, pb, item] = await Promise.all([faceOf(a), faceOf(b), id ? picOf(`https://static.runelite.net/cache/item/icon/${+id}.png`) : null]);
  await drawCard(cv, { y: C.y, seed: a.length + b.length, label: `${a} and ${b}, Sanity Wrapped ${C.y}. ${type.t}, ${type.x}`, facts }, null, (o) => {
    const { c } = o; cardTitle(o, `${a} & ${b}`, type);
    face(o, pa, a, 355, 655, 200, 9, "#22d3ee"); face(o, pb, b, 725, 655, 200, 9, "#fbbf24");
    if (item) { c.fillStyle = "#050913"; c.beginPath(); c.arc(540, 800, 88, 0, 7); c.fill(); c.imageSmoothingEnabled = false; c.drawImage(item, 540 - item.width * 1.75, 800 - item.height * 1.75, item.width * 3.5, item.height * 3.5); c.imageSmoothingEnabled = true; }
  });
}

/* ---------- The pages ---------- */
function wrapped(y, name, i, other) {
  y = +y || WRAP_YEAR; if (y < WRAP_FIRST || y > WRAP_YEAR) y = WRAP_YEAR;
  if (!name) return wrapHome(y);
  const u = userOf(name); if (!u) { main.innerHTML = head("Member not found", `Nobody in the clan is called ${esc(name)}. They may have left or changed their name.`) + `<div class="wrap body"><a class="btn" href="#wrapped">Wrapped ${y}</a></div>`; return; }
  const mate = i === "with" && userOf(other || "") !== u ? userOf(other || "") : null;
  document.title = `${u.displayName}${mate ? " and " + mate.displayName : ""}, Sanity Wrapped ${y}`;
  main.innerHTML = '<section class="wr" aria-label="Wrapped"></section>';
  fill($(".wr"), wrapClan(y).then((C) => wrapSlides(u, C, mate)), (S, el) => {
    const [back, front] = [scene("night", u.displayName.length + 4), scene("dawn", u.displayName.length + 9)].map((s) => s.join("")), still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.innerHTML = `<div class="wr-bg">${back}</div><div class="wr-bg">${front}</div><nav class="wr-p wrap" aria-label="Slides">${S.map((s, k) => `<button data-to="${k}" aria-label="Slide ${k + 1} of ${S.length}"></button>`).join("")}</nav><div class="wr-s" aria-live="polite"></div><div class="wr-b wrap"><button class="btn ghost" data-step="-1">Back</button><span></span><button class="btn" data-step="1">Next</button></div>`;
    let at = i === "with" ? Math.max(0, S.findIndex((s) => s.id === "duo")) : Math.min(Math.max((+i || 1) - 1, 0), S.length - 1);
    const show = () => {
      const s = S[at], st = $(".wr-s", el); st.innerHTML = `<div class="wrap wr-in ${s.side ? "two" : ""}" data-s="${s.id}"><div class="wr-x">${s.html}</div>${s.side ? `<div class="wr-y">${s.side}</div>` : ""}</div>`;
      $$(".wr-bg", el).forEach((b, k) => b.classList.toggle("on", k === at % 2)); $$("[data-to]", el).forEach((b, k) => { b.classList.toggle("on", k <= at); b.toggleAttribute("aria-current", k === at); });
      $(".wr-b span", el).textContent = `${at + 1} of ${S.length}`; $("[data-step='-1']", el).disabled = !at; $("[data-step='1']", el).disabled = at === S.length - 1;
      if (s.later) fill($("[data-later]", st), s.later(), (h, e) => { e.innerHTML = h; });
      if (s.pick) s.pick($("input", st));
      if (s.card) { (s.card.duo ? duoCard : wrapCard)($("canvas", st), s.card).catch((e) => console.warn(e)); $("[data-pic=copy]", st).hidden = !(navigator.clipboard?.write && globalThis.ClipboardItem); }
      if (!still && !document.hidden) $$("[data-up]", st).forEach(countUp);
      avatars(); dispatchEvent(new Event("page"));
    };
    const go = (k) => { if (k < 0 || k >= S.length || k === at) return; at = k; history.replaceState(null, "", S[at].link || `${wrapLink(u.displayName, y)}${at ? "/" + (at + 1) : ""}`); show(); };
    el.onclick = async (e) => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.to) return go(+b.dataset.to); if (b.dataset.step) return go(at + +b.dataset.step);
      const ok = $(".wr-ok", el), s = S[at], url = `${LIVE}/${s.link || wrapLink(u.displayName, y)}`;
      try {
        if ("copy" in b.dataset) { await navigator.clipboard.writeText(url); ok.textContent = "The link is copied."; }
        else if (b.dataset.pic) {
          const blob = new Promise((r, no) => $("canvas", el).toBlob((x) => x ? r(x) : no(new Error("no picture")), "image/png"));
          if (b.dataset.pic === "copy") { await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]); ok.textContent = "The picture is copied. Paste it in Discord."; }
          else { const a = document.createElement("a"); a.href = URL.createObjectURL(await blob); a.download = `sanity-wrapped-${y}-${snake(s.card.name)}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4); }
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
  finder($("#wr-q"), (n) => wrapLink(n, y));
  fill($("#wr-c"), wrapClan(y), (C, el) => {
    const all = (k) => sum(Object.values(C.L[k] || {}), (v) => v), top = (k, t, f = num) => C.L[k] ? `<section class="panel"><h2>${t}</h2>${barList(Object.entries(C.L[k]).map(([name, v]) => ({ name, v })).sort((a, b) => b.v - a.v).slice(0, 5), f)}</section>` : "", fig = (t, v) => v ? `<div><dt>${t}</dt><dd>${v}</dd></div>` : "";
    const D = [...C.D].sort((a, b) => b.v - a.v)[0];
    const talks = C.chat ? talkMonths(C.chat).map((l, i) => l.length ? `<li><span>${MONTHS[i]}</span><b>${TALK[l[0].k][0]}</b><small>${num(l[0].v)} messages${l[1] ? `. Also: ${TALK[l[1].k][0]}` : ""}</small></li>` : "").filter(Boolean) : [];
    el.innerHTML = `${C.over ? "" : `<p class="note">${y} is not over yet. These are the numbers until today.</p>`}<dl class="figs wide wr-g">${fig("Hours bossed", num(all("ehb"))) + fig("Drops", num(C.D.length)) + fig("Value of all drops", gp(sum(C.D, (d) => d.v) * 1e6)) + fig("Clan records broken", num(C.rec.length)) + fig("PBs submitted", num(C.py.length)) + fig("Diary carries", num(C.carry.length)) + fig("Messages in Discord", num(all("messages"))) + fig("Hours in voice", num(all("voice")))}</dl>
      ${D ? `<p class="wr-d">${ico(itemId(D.notes))}<span>Best drop of the year: <b>${esc(dropName(D))}</b>, ${gp(D.v * 1e6)}, by ${names(D.who)} on ${date(D.t)}</span></p>` : ""}
      <div class="wr-tops">${top("ehb", "Hours bossed")}${top("loot", "Value of drops", (v) => gp(v * 1e6))}${top("clan", "Drops with the clan")}${top("pbs", "New PBs")}${top("carries", "Diary carries")}${top("messages", "Messages")}${top("voice", "Hours in voice")}${top("events", "Tile points", dec)}${Object.keys(PUZZLES).map((k) => top("p." + k, k === "rngdle" ? "RNGdle, best result" : `${PUZZLES[k]}, average`)).join("")}${top("h.swear", "The swear jar")}</div>
      ${talks.length ? `<h2>What the clan talked about</h2><ol class="wr-mo">${talks.join("")}</ol>` : ""}
      <p class="faint">Only members who are in the clan now are counted in the lists.</p>`;
  }, `Loading ${y}. The first time takes a few seconds`);
}
