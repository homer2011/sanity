"use strict";
/* Where everything comes from. Nothing is ever changed here: the pages only read.
   Answers are kept in the browser for a while, so a second visit is quick. */
const LIVE = "https://sanityosrs.com";
const SITE = typeof location !== "undefined" && /(^|\.)sanityosrs\.com$/.test(location.hostname) ? "" : LIVE;
const API = SITE + "/api", WOM = "https://api.wiseoldman.net/v2", RP = "https://api.runeprofile.com/v1", GROUP = 230;

const DB = (() => {
  if (typeof indexedDB === "undefined") return { get: async () => null, set: async () => {} };
  const open = new Promise((ok, no) => { const r = indexedDB.open("sanity-new", 1); r.onupgradeneeded = () => r.result.createObjectStore("kv"); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  open.catch(() => {});
  const run = (mode, f) => open.then((d) => new Promise((ok, no) => { const q = f(d.transaction("kv", mode).objectStore("kv")); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }));
  return { get: (k) => run("readonly", (s) => s.get(k)).catch(() => null), set: (k, v) => run("readwrite", (s) => s.put(v, k)).catch(() => {}) };
})();

async function json(url, sec = 45) {
  const r = await fetch(url, { signal: AbortSignal.timeout(sec * 1000) });
  if (!r.ok) throw Object.assign(new Error(r.status + " from " + url), { status: r.status });
  return r.json();
}
const mem = new Map();
// Keeps an answer for some minutes. If a source is down, the last answer is used.
function cached(key, min, make) {
  const m = mem.get(key);
  if (m && Date.now() - m.t < min * 6e4) return m.p;
  const p = (async () => {
    const old = await DB.get(key);
    if (old && Date.now() - old.t < min * 6e4) return old.d;
    try { const d = await make(old?.d); DB.set(key, { t: Date.now(), d }); return d; } catch (e) { if (old) return old.d; throw e; }
  })();
  mem.set(key, { t: Date.now(), p });
  p.catch(() => mem.delete(key));
  return p;
}
const api = (path, min = 10) => cached(path, min, () => json(API + path));
const rows = (x) => Array.isArray(x) ? x : x.data || [];
const missing = (p) => p.catch((e) => { if (e.status === 404 || e.status === 400) return null; throw e; });
// WiseOldMan allows 20 questions a minute, so wait and ask again when it says no
const wom = (path, min = 30) => cached("wom" + path, min, async () => {
  for (let i = 0; ; i++) try { return await json(WOM + path); } catch (e) { if (e.status !== 429 || i > 3) throw e; await new Promise((r) => setTimeout(r, 16000)); }
});
// RuneProfile. The clan's API keeps copies, and is asked first. RuneProfile itself only when that gives no answer.
const RP_DROPS = "activityTypes=valuable_drop,new_item_obtained,pet_obtained";
// { full, activities } of an account, or null when it is not on RuneProfile (asked again after some minutes)
const rpAccount = (n) => cached("rpa " + normName(n), 5, async () => {
  const id = encodeURIComponent(n);
  try { const d = await json(`${API}/runeprofile/account/${id}`, 15); return d.full ? d : null; } catch { /* ask RuneProfile */ }
  const full = await missing(json(`${RP}/accounts/${id}/full`, 15));
  return full && { full, activities: (await json(`${RP}/accounts/${id}/activities?limit=50&${RP_DROPS}`, 15).catch(() => ({}))).activities || [] };
});
const rpPets = () => cached("rppets", 10, () => json(API + "/runeprofile/pets", 15).catch(() => json(RP + "/clans/Sanity/activities?limit=50&activityTypes=pet_obtained", 15)));

/* ---------- Names ---------- */
const normName = (x) => (x || "").toLowerCase().replace(/_/g, " ").replace(/\*/g, "").replace(/\s+/g, " ").trim();
const normDrop = (x) => (x || "").toLowerCase().replace(/['’‘´]/g, "").replace(/\s+/g, " ").trim();
const words = (x) => String(x || "").toLowerCase().replace(/['’`]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const snake = (x) => (x || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
const list = (x) => [...new Set((x || "").split(",").map((s) => s.trim().replace(/\*+/g, "")).filter(Boolean))];

let USERS = [], NAMES = {}, RAW = null;
const users = () => api("/users", 10).then((all) => {
  if (RAW === all) return USERS;
  // "NonClannie" stands for people outside the clan in the drop log, so it is not a member
  const u = all.filter((x) => x.displayName !== "NonClannie"); RAW = all; USERS = u; NAMES = {};
  for (const x of u) { x.rsns = [x.mainRSN, x.altRSN, x.alt2RSN].map((n) => (n || "").trim()).filter((n, i, l) => n && !/^add alt|^none$|^n\/a$|^remove$|^no ironmen$/i.test(n) && l.findIndex((o) => normName(o) === normName(n)) === i); NAMES[normName(x.displayName)] ??= x; }
  for (const i of [0, 1, 2]) for (const x of u) if (x.rsns[i]) NAMES[normName(x.rsns[i])] ??= x;
  return u;
});
const userOf = (n) => NAMES[normName(n)];
const nameOf = (n) => userOf(n)?.displayName || n;

/* ---------- The big logs: everything once, after that only what is new ---------- */
const bigLog = (key, path, shrink) => cached(key, 5, async (old) => {
  const get = async (n) => rows(await json(`${API}${path}?per_page=${n}`, 90)).map(shrink);
  if (old && Date.now() - old.full < 864e5) {
    const fresh = await get(400), m = new Map(old.rows.map((r) => [r.id, r]));
    if (fresh.length && fresh.at(-1).id <= (old.rows[0]?.id || 0)) { for (const r of fresh) m.set(r.id, r); return { full: old.full, rows: [...m.values()].sort((a, b) => b.id - a.id) }; }
  }
  return { full: Date.now(), rows: await get(100000) };
}).then((x) => x.rows);
const smallDrop = (d) => ({ id: d.Id, by: d.submitter || "", who: list(d.member_names), notes: d.notes || "", v: +d.value || 0, st: (d.status_name || "").toUpperCase(), img: d.imageUrl || "", t: Date.parse(d.submittedDate), rt: Date.parse(d.reviewedDate) || 0, rv: d.reviewer || "", b: +d.bingo || 0 });
const drops = () => bigLog("drops", "/drops", smallDrop);
const smallPoint = (p) => ({ id: p.Id, n: p.displayName, p: +p.points || 0, note: p.notes || "", t: Date.parse(p.date) });
const points = () => bigLog("points", "/points", smallPoint);
// The newest drops only, for the front page
const newDrops = async () => mem.has("drops") || await DB.get("drops") ? drops() : cached("newdrops", 5, async () => rows(await json(API + "/drops?per_page=300")).map(smallDrop));
const secs = (t) => String(t || "").split(":").reduce((s, x) => s * 60 + +x, 0);
// ok: false when a teammate has left the clan. It still counts for the diary, not for the hiscores.
const pbs = () => cached("pbs", 15, async () => rows(await json(API + "/personalbests")).filter((p) => p.time).map((p) => ({ id: p.submissionId, b: p.boss_name, n: +p.scale || 1, s: secs(p.time), who: list(p.member_names), img: p.imageUrl || "", t: Date.parse(p.submittedDate), ok: p.status === 2 })));

/* ---------- Pictures of drops ---------- */
// The picture if its link still works. Links to pictures on Discord stop after a day ("ex" says when).
const picture = (u) => { if (!/^https?:\/\/(?!test\.com)/.test(u || "") || /discord\.com\/channels/.test(u)) return null; if (/^https:\/\/(cdn|media)\.discordapp\.(com|net)\//.test(u)) return parseInt((u.match(/[?&]ex=([0-9a-f]+)/i) || [])[1] || "0", 16) * 1000 > Date.now() ? u : null; return u; };
// The drop or PB that points were given for. Points for a drop are saved within seconds of its approval.
let SOURCES = null;
const loadSources = () => Promise.all([drops(), pbs()]).then(([d, p]) => { if (SOURCES?.d === d && SOURCES.p === p) return; const m = {}; for (const x of d) if (x.rt) (m[normDrop(x.notes)] ||= []).push(x); SOURCES = { d, p, drops: m, pbs: new Map(p.map((x) => [x.id, x])) }; });
const sourceOf = (p) => { if (!SOURCES) return {}; const n = /\bpb #(\d+)/i.exec(p.note); return n ? { pb: SOURCES.pbs.get(+n[1]) } : { drop: (SOURCES.drops[normDrop(p.note.split(",")[0])] || []).find((d) => Math.abs(d.rt - p.t) < 15e3) }; };
