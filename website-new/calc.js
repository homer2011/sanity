"use strict";
/* Everything that is worked out from the data: bosses, PBs, diary, ranks, activity and events. */
const r1 = (x) => Math.round(x * 10) / 10;
const sum = (l, f) => l.reduce((s, x) => s + f(x), 0);

/* ---------- Bosses and items ---------- */
const ICON_ALIAS = { theatre_of_blood_hard_mode: "theatre_of_blood", chambers_of_xeric_challenge_mode: "chambers_of_xeric", tombs_of_amascut_expert: "tombs_of_amascut", the_corrupted_gauntlet: "the_gauntlet", corrupted_gauntlet: "the_gauntlet", phosanis_nightmare: "the_nightmare", phosani_s_nightmare: "the_nightmare", nightmare: "the_nightmare", sol_heredit: "fortis_colosseum", tzkal_zuk: "the_inferno", tztok_jad: "the_fight_caves", callisto: "callisto_and_artio", artio: "callisto_and_artio", venenatis: "venenatis_and_spindel", spindel: "venenatis_and_spindel", vetion: "vet_ion_and_calvar_ion", calvarion: "vet_ion_and_calvar_ion", dagannoth_rex: "dagannoth_kings", dagannoth_prime: "dagannoth_kings", dagannoth_supreme: "dagannoth_kings", lunar_chests: "moons_of_peril", the_royal_titans: "royal_titans", kreearra: "kree_arra", kril_tsutsaroth: "k_ril_tsutsaroth", the_fractured_archives: "the_fractured_archive" };
const bossIcon = (m) => PAGE_ICONS[m] || PAGE_ICONS[ICON_ALIAS[m]] || PAGE_ICONS["the_" + m] || PAGE_ICONS[m.replace(/^the_/, "")] || null;
const BOSS_NAMES = { kril_tsutsaroth: "K'ril Tsutsaroth", kreearra: "Kree'arra", chambers_of_xeric_challenge_mode: "Chambers of Xeric CM", theatre_of_blood_hard_mode: "Theatre of Blood HM", tombs_of_amascut_expert: "Tombs of Amascut expert", phosanis_nightmare: "Phosani's Nightmare", vetion: "Vet'ion", calvarion: "Calvar'ion", tzkal_zuk: "TzKal-Zuk", tztok_jad: "TzTok-Jad", the_corrupted_gauntlet: "Corrupted Gauntlet", lunar_chests: "Moons of Peril" };
const bossName = (m) => BOSS_NAMES[m] || m.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()).replace(/ Of /g, " of ").replace(/ The /g, " the ").replace(/ And /g, " and ");
const itemKeys = Object.keys(ITEM_IDS), itemSeen = {};
const itemId = (n) => itemSeen[n] ??= (() => {
  const pet = onlyPet(n); if (pet) return PETS.get(pet);
  const k = normDrop(n), b = k.replace(/\s*\(.*\)$/, "");
  return ITEM_IDS[k] || ITEM_IDS[b] || ITEM_IDS[itemKeys.find((x) => (k.length > 3 && x.startsWith(k)) || (k.length > 7 && k.startsWith(x) && x.length > 6))] || 0;
})() || null;
// The board says things like "Levi or Vard", so try every part and the nicknames
const NICK = { levi: "the_leviathan", vard: "vardorvis", whisp: "the_whisperer", duke: "duke_sucellus", slayer_bosses: "araxxor", dks: "dagannoth_rex", dag_kings: "dagannoth_rex", cox: "chambers_of_xeric", tob: "theatre_of_blood", toa: "tombs_of_amascut", cg: "the_corrupted_gauntlet", corrupted_gauntlet: "the_corrupted_gauntlet", inferno: "tzkal_zuk", colosseum: "sol_heredit", fortis_colosseum: "sol_heredit", nightmare: "nightmare", graardor: "general_graardor", bandos: "general_graardor", zammy: "kril_tsutsaroth", sara: "commander_zilyana", arma: "kreearra", kree_arra: "kreearra" };
const tileBoss = (n) => { for (const p of [n, ...n.split(/ or |\/|\+|&|,/i)]) { const k = snake(p); for (const q of [k, NICK[k], "the_" + k]) if (q && BOSS_ART[q]) return q; } return null; };

/* ---------- Pets ---------- */
// Every pet in the order of the collection log, with the number of its picture. Add a new pet here when it comes to the game
const PETS = new Map([["Abyssal orphan", 13262], ["Ikkle Hydra", 22746], ["Callisto cub", 13178], ["Hellpuppy", 13247], ["Pet chaos elemental", 11995], ["Pet Zilyana", 12651], ["Pet dark core", 12816], ["Pet Dagannoth Prime", 12644], ["Pet Dagannoth Supreme", 12643], ["Pet Dagannoth Rex", 12645], ["TzRek-Jad", 13225], ["Pet General Graardor", 12650], ["Baby Mole", 12646], ["Noon", 21748], ["Jal-Nib-Rek", 21291], ["Kalphite Princess", 12647], ["Prince Black Dragon", 12653], ["Pet Kraken", 12655], ["Pet Kree'arra", 12649], ["Pet K'ril Tsutsaroth", 12652], ["Scorpia's offspring", 13181], ["Skotos", 21273], ["Pet Smoke Devil", 12648], ["Venenatis spiderling", 13177], ["Vet'ion jr.", 13179], ["Vorki", 21992], ["Phoenix", 20693], ["Pet Snakeling", 12921], ["Olmlet", 20851], ["Lil' Zik", 22473], ["Bloodhound", 19730], ["Pet Penance Queen", 12703], ["Heron", 13320], ["Rock golem", 13321], ["Beaver", 13322], ["Baby chinchompa", 13324], ["Giant Squirrel", 20659], ["Tangleroot", 20661], ["Rocky", 20663], ["Rift guardian", 20665], ["Herbi", 21509], ["Chompy chick", 13071], ["Sraracha", 23495], ["Smolcano", 23760], ["Youngllef", 23757], ["Little Nightmare", 24491], ["Lil' Creator", 25348], ["Tiny tempor", 25602], ["Nexling", 26348], ["Abyssal protector", 26901], ["Tumeken's guardian", 27352], ["Muphin", 27590], ["Wisp", 28246], ["Baron", 28250], ["Butch", 28248], ["Lil'viathan", 28252], ["Scurry", 28801], ["Smol Heredit", 28960], ["Quetzin", 28962], ["Nid", 29836], ["Huberte", 30152], ["Moxi", 30154], ["Bran", 30622], ["Yami", 30888], ["Dom", 31130], ["Soup", 31283], ["Gull", 31285], ["Beef", 33124], ["Maggot marquess", 33642], ["Mr McGroot", 34040], ["Aggy", 34042], ["Orion", 34646]]);
// Drops are typed by hand, so a pet can also have the name of its boss ("levi pet") or a typing mistake
// "Dagannoth King Pet" doesn't say which of the three it is. Those count as Rex
const PET_BOSS = { "Abyssal orphan": "sire, abyssal sire", "Ikkle Hydra": "hydra, alchemical hydra", "Callisto cub": "callisto, artio", Hellpuppy: "cerberus, cerb", "Pet Zilyana": "sara, saradomin", "Pet dark core": "corp, corporeal beast, corporeal critter", "Pet Dagannoth Prime": "prime", "Pet Dagannoth Supreme": "supreme", "Pet Dagannoth Rex": "rex, dks, dagannoth king, dagannoth kings", "TzRek-Jad": "jad", "Pet General Graardor": "bandos, graardor", "Baby Mole": "mole, giant mole", Noon: "grotesque guardians, gargoyle boss", "Jal-Nib-Rek": "zuk, inferno, nibbler", "Kalphite Princess": "kalphite, kalpite, kalphite queen, kq", "Prince Black Dragon": "kbd, king black dragon", "Pet Kree'arra": "arma, armadyl, kree", "Pet K'ril Tsutsaroth": "zammy, zamorak, kril", "Scorpia's offspring": "scorpia", Skotos: "skotizo", "Pet Smoke Devil": "thermy, thermonuclear smoke devil", "Venenatis spiderling": "venenatis, spindel", "Vet'ion jr.": "vetion, calvarion", Vorki: "vorkath", Phoenix: "wintertodt", "Pet Penance Queen": "penance", "Pet Snakeling": "zulrah", Olmlet: "olm, cox, chambers", "Lil' Zik": "zik, tob, verzik", "Rock golem": "mining, rock mining", Heron: "fishing", Beaver: "woodcutting, wc", "Giant Squirrel": "agility", Tangleroot: "farming", Rocky: "thieving", "Rift guardian": "runecrafting, runecraft, rc", Sraracha: "sarachnis", Smolcano: "zalcano", Youngllef: "gauntlet, cg, corrupted gauntlet", "Little Nightmare": "nightmare", "Tiny tempor": "tempoross", Nexling: "nex", "Abyssal protector": "gotr", "Tumeken's guardian": "toa, tumeken, warden", Muphin: "muspah, phantom muspah", Wisp: "whisperer, whisp", Baron: "duke, duke sucellus", Butch: "vard, vardorvis", "Lil'viathan": "levi, leviathan", Scurry: "scurrius", "Smol Heredit": "colo, colosseum, heredit, sol heredit", Nid: "araxxor, arax", Huberte: "huey, hueycoatl", Moxi: "amoxliatl", Bran: "fire and ice, royal titans", Yami: "yama", Dom: "doom, delve", Beef: "brutus", "Maggot marquess": "maggot", Orion: "tfa, archive" };
const PET_TYPO = { "Lil' Zik": "zik, lilzik, zil zik, zikker, lil zickler, little ziegler", Huberte: "hubert", Hellpuppy: "hellpup", "Pet dark core": "corporeal critter", Beaver: "beava", Tangleroot: "zmangleroot", "Rift guardian": "zift zuardian, rift gaurdian", "Tumeken's guardian": "tumakens guardian, tumekins guardin", Sraracha: "sracha, saracha, spicy sriracha", "TzRek-Jad": "tsrek jad", "Tiny tempor": "tiny tempo3, tempoross", "Lil'viathan": "lil viathon, levitivian", "Callisto cub": "callist cub, cub", "Giant Squirrel": "squirrel, squeerel", Bran: "brandy, bran zet", "Prince Black Dragon": "kbd", "Little Nightmare": "lil nightmare, lil zightmare", Nid: "nid2, nid3", "Chompy chick": "chompy", "Baby chinchompa": "chinchompa", "Rock golem": "golem", "Pet chaos elemental": "chaos ele", "Maggot marquess": "maggot guy", Scurry: "scur us", "Pet K'ril Tsutsaroth": "zammy zet", Vorki: "vork cuh", "Pet Smoke Devil": "thermy", "Jal-Nib-Rek": "nibbler", "Pet Dagannoth Prime": "prime", Baron: "sucellus", Dom: "doomsux, dominique, dommy mommy" };
const petKeys = (o) => Object.entries(o).flatMap(([n, l]) => l.split(", ").map((k) => [k, n]));
const PET_NAME = new Map([...petKeys(PET_TYPO), ...[...PETS.keys()].flatMap((n) => [[words(n), n], [words(n).replace(/^pet /, ""), n]])]), PET_NICK = new Map(petKeys(PET_BOSS));
// The pet when the drop is only a pet. "Bran" is one, "Horn of Bran" is not. "beaver #12" and "dupe beaver" are beavers too
const onlyPet = (notes) => { const w = words(notes), k = w.replace(/\b(pets?|dupe|new|alt|v?\d+)\b/g, " ").replace(/\s+/g, " ").trim(); return PET_NAME.get(k) || (/\bpets?\b/.test(w) && PET_NICK.get(k)) || null; };
const petSeen = new Map();
// The same, and also for a pet between other items: "Dragon Claws + Olmlet"
const petOf = (notes) => { if (!petSeen.has(notes)) petSeen.set(notes, onlyPet(notes) || String(notes || "").split(/[+&,/]|\band\b/i).map(onlyPet).find(Boolean) || (/\bolmlet\b/i.test(notes) ? "Olmlet" : null)); return petSeen.get(notes); };
const isPet = (notes) => !!petOf(notes) || /\bpets?\b/i.test(notes);
// The pets in the clan's drop log: { name: drops, newest first }. A pet belongs to one member, so a drop with more names doesn't say whose it is
const petDrops = (mine) => { const o = {}; for (const d of mine) { const p = d.who.length < 2 && petOf(d.notes); if (p) (o[p] ??= []).push(d); } return o; };

/* ---------- PBs and the diary ---------- */
// One fixed order and one spelling for every member
const PB_BOSSES = [["Chambers of Xeric", "Chambers of Xeric", "chambers_of_xeric"], ["Chambers of Xeric (Challenge Mode)", "Chambers of Xeric CM", "chambers_of_xeric_challenge_mode"], ["Theatre of Blood", "Theatre of Blood", "theatre_of_blood"], ["Theatre of Blood (Hard Mode)", "Theatre of Blood HM", "theatre_of_blood_hard_mode"], ["Tombs of Amascut", "Tombs of Amascut", "tombs_of_amascut"], ["The Fractured Archives", "The Fractured Archive", "the_fractured_archive"], ["Corrupted Gauntlet", "Corrupted Gauntlet", "the_corrupted_gauntlet"], ["Fortis Colosseum", "Fortis Colosseum", "sol_heredit"], ["TzKal-Zuk", "Inferno", "tzkal_zuk"], ["TzTok-Jad", "Fight Caves", "tztok_jad"]];
const pbInfo = (b) => { const i = PB_BOSSES.findIndex((x) => x[0] === b); return i < 0 ? { i: 99, n: b, m: snake(b) } : { i, n: PB_BOSSES[i][1], m: PB_BOSSES[i][2] }; };
const size = (n) => ["", "Solo", "Duo", "Trio"][n] || n + "-man";
// 16:29.40, and 2:00:12.00 from an hour up
const pbTime = (s) => { const c = Math.round(s * 100), h = Math.floor(c / 360000), m = Math.floor(c / 6000) % 60, r = ((c % 6000) / 100).toFixed(2).padStart(5, "0"); return h ? `${h}:${String(m).padStart(2, "0")}:${r}` : `${m}:${r}`; };
const TIERS = ["Easy", "Medium", "Hard", "Elite", "Master"], TIER_POINTS = [1, 3, 6, 10, 15];
const diaryGoals = (d) => TIERS.map((t) => d["time" + t] ? secs(d["time" + t]) : null);
const tierOf = (times, b, n, s) => { const d = times.find((x) => x.name === b && +x.scale === n); if (!d) return null; let r = 0; diaryGoals(d).forEach((g, i) => { if (g != null && s <= g) r = i + 1; }); return r; };
const bestPbs = (all, name) => { const k = normName(name), m = {}; for (const p of all) if (p.who.some((w) => normName(w) === k)) { const q = p.b + "|" + p.n; if (!m[q] || p.s < m[q].s) m[q] = p; } return Object.values(m).sort((a, b) => pbInfo(a.b).i - pbInfo(b.b).i || a.b.localeCompare(b.b) || a.n - b.n); };
// The clan ranking per boss and team size: every team once, with its best time. A team with somebody who left the clan is not in it
const BOARDS = new WeakMap();
function pbBoards(all) {
  if (BOARDS.has(all)) return BOARDS.get(all);
  const m = {}, seen = new Set();
  for (const p of all.filter((p) => p.ok).sort((p, q) => p.s - q.s || p.t - q.t)) {
    const q = p.b + "|" + p.n, k = q + "|" + p.who.map(normName).sort().join();
    if (!seen.has(k)) { seen.add(k); (m[q] ??= []).push(p); }
  }
  BOARDS.set(all, m); return m;
}
// The place of a member in such a ranking, with their fastest team
const pbPlace = (board = [], name) => { const k = normName(name), i = board.findIndex((p) => p.who.some((w) => normName(w) === k)); return i < 0 ? null : { n: i + 1, of: board.length, p: board[i] }; };
// Every clan record of a boss and team size, oldest first, with how long it stood (days, null when not known).
// The same times as in the hiscores. Newest record first
function clanRecords(all) {
  return Object.entries(pbBoards(all)).map(([k, L]) => {
    const [b, n] = k.split("|"), H = [], known = (p) => p.t < OLD_PB ? 0 : p.t;
    for (const p of all.filter((p) => p.ok && p.b === b && p.n === +n).sort((p, q) => known(p) - known(q) || p.s - q.s)) if (!H.length || p.s < H.at(-1).s) H.push({ ...p, d: H.length ? H.at(-1).s - p.s : null });
    H.forEach((p, i) => { p.days = p.t < OLD_PB ? null : ((H[i + 1]?.t || Date.now()) - p.t) / 864e5; });
    const x = pbInfo(b); return { b, nm: x.n, m: x.m, i: x.i, size: +n, H, now: H.at(-1), next: L[1], of: L.length };
  }).sort((p, q) => q.now.t - p.now.t);
}
// The PBs from before October 2023 were all saved on one day, so the day they were set is not known
const OLD_PB = Date.UTC(2023, 9, 1), pbDate = (t) => t < OLD_PB ? "Before October 2023" : date(t);
// Every submitted time of a member, oldest first. d: the difference with the best time before it
function pbRuns(list, name) {
  const k = normName(name), best = {};
  return list.filter((p) => p.who.some((w) => normName(w) === k)).sort((p, q) => p.t - q.t || p.s - q.s).map((p) => {
    const q = p.b + "|" + p.n, d = best[q] == null ? null : p.s - best[q], pb = d == null || d < 0;
    if (pb) best[q] = p.s;
    return { ...p, d, pb };
  });
}

/* ---------- One list of everything a member did ---------- */
// The PBs of a member. The ones from before October 2023 are left out, because their day is not known
const pbFeed = (all, times, name) => pbRuns(all, name).filter((p) => p.pb && p.t >= OLD_PB).map((p) => ({ k: "pb", t: p.t, p, tier: tierOf(times, p.b, p.n, p.s) }));
// The points of a diary carry join the PB they were for. An elite and a master carry of one PB become one row
function feedRows({ drops = [], pbs = [], points = [], ranks = [] }) {
  const of = {}, L = [...drops, ...ranks];
  for (const r of pbs) L.push(of[r.p.id] = { ...r, pts: 0 });
  for (const p of points) {
    const id = /\bpb #(\d+)/i.exec(p.note)?.[1], x = id && of[id];
    if (!x) { const r = { ...p }; if (id) of[id] = r; L.push(r); }
    else if (x.k === "pb") x.pts += p.p;
    else { if (/^master/i.test(p.note)) x.note = p.note; x.p += p.p; }
  }
  return L.sort((a, b) => b.t - a.t);
}

/* ---------- Ranks ---------- */
const cap = (s) => s ? s[0].toUpperCase() + s.slice(1).toLowerCase() : "";
function nextRanks(u, ranks) {
  const c = +u.rankId, up = ranks.filter((r) => r.id > c && r.id > 1).sort((a, b) => a.id - b.id), di = (r) => r.diaryPointRequirement || r.masterDiaryRequirement;
  const p = up.find((r) => !di(r)), d = up.find(di);
  return { trial: c === 1, max: !up.length, points: p, diary: d && (!p || d.pointRequirement <= p.pointRequirement) ? d : null };
}

/* ---------- Rank changes ---------- */
// In 2026 the clan added the ranks Member, Hero and Mythic, and the numbers of the other ranks moved up. Older changes keep their old number,
// and the server reads that as a rank of today, which gives the wrong name. So the numbers are put right here:
// - until 16 April: OLD_RANK. The titles that the clan gave in the game, saved on WiseOldMan, show which rank each number was
// - until 1 May, when everybody got a new rank: Lowbob had the number of Member, and Noble had the number of Hero
const RANKS_MOVED = Date.UTC(2026, 3, 16), RANKS_NEW = Date.UTC(2026, 4, 1, 16), OLD_RANK = { 3: 4, 4: 5, 5: 6, 6: 7, 7: 9, 8: 10, 9: 11, 10: 12 }, SWAPPED = { 3: 2, 8: 7 };
// All rank changes, newest first. { n: member, a: number before, b: number after, was and to: their names }
const rankLog = () => cached("ranklog", 10, async () => {
  const page = (i) => json(`${API}/rankChanges?per_page=500&page=${i}`), [one, R] = await Promise.all([page(1), api("/ranks", 60).then(rows)]);
  const rest = await Promise.all(Array.from({ length: Math.max(0, one.pagination.total_pages - 1) }, (_, i) => page(i + 2)));
  const name = Object.fromEntries(R.map((r) => [r.id, r.name])), last = {}, L = [];
  for (const c of [one, ...rest].flatMap((p) => p.data).sort((p, q) => Date.parse(p.actionDate) - Date.parse(q.actionDate))) {
    const n = c.displayName, t = Date.parse(c.actionDate), q = last[n], key = c.rankId_before + ">" + c.rankId_after;
    const right = (id, today) => (t < RANKS_MOVED ? OLD_RANK[id] : !today && SWAPPED[id]) || id;
    const a = right(c.rankId_before, t > RANKS_NEW + 864e5 || q?.t > RANKS_NEW), b = right(c.rankId_after, t > RANKS_NEW);
    // Pressing the button in Discord twice saved the same change twice. And a Lowbob who stayed Lowbob on 1 May has no change
    if (a === b || q?.key === key && t - q.t < 864e5) continue;
    L.push(last[n] = { n, t, a, b, key, was: name[a] || c.rank_before, to: name[b] || c.rank_after });
  }
  return L.reverse();
});
// The changes of one member, oldest first. A change that was undone within a week was a correction, so it is left out
function rankSteps(log, name) {
  const o = [];
  for (const c of log.filter((c) => c.n === name).reverse()) {
    const i = o.findLastIndex((q) => q.a === c.b && c.t - q.t < 7 * 864e5);
    if (i < 0) o.push(c); else o.length = i;
  }
  return o;
}
/* ---------- Lines over time ---------- */
// Points at every moment, counted back from today's total. The points log starts in October 2023
function pointLine(u, log) {
  const L = log.filter((p) => normName(p.n) === normName(u.displayName)).sort((a, b) => b.t - a.t), o = [];
  let v = +u.points || 0;
  for (const p of L) { o.push({ t: p.t, v: Math.max(0, v) }); v -= p.p; }
  if (L.length) o.push({ t: L.at(-1).t - 1, v: Math.max(0, v) });
  return o.reverse();
}
// The history WiseOldMan has of one account. The address never changes, so the browser keeps one copy per account
const womLine = (n, metric) => missing(wom(`/players/${enc(n)}/snapshots/timeline?metric=${metric}&startDate=2013-01-01T00:00:00.000Z&endDate=2100-01-01T00:00:00.000Z`)).then((l) => (l || []).filter((x) => x.value >= 0).map((x) => ({ t: Date.parse(x.date), v: x.value })).sort((a, b) => a.t - b.t));
// Main and alts added up. An alt counts from the start with its first known number, so adding one later gives no jump
function addLines(lines) {
  const now = lines.map((l) => l[0]?.v || 0);
  return lines.flatMap((l, i) => l.map((p) => ({ ...p, i }))).sort((a, b) => a.t - b.t).map((p) => { now[p.i] = p.v; return { t: p.t, v: sum(now, (v) => v) }; });
}

/* ---------- WiseOldMan ---------- */
const enc = encodeURIComponent;
const monthRange = (y, m) => { const a = new Date(Date.UTC(y, m, 1)), b = new Date(Math.min(Date.UTC(y, m + 1, 1), new Date().setUTCHours(24, 0, 0, 0))); return `startDate=${a.toISOString()}&endDate=${b.toISOString()}`; };
// Gained by everybody in a month, main and alts together. WiseOldMan ignores the limit and sends everybody at once.
// Should it use pages again, the second one is asked for too. Every account counts once.
const gained = (metric, y, m) => users().then(async () => {
  const o = {}, page = (from) => wom(`/groups/${GROUP}/gained?metric=${metric}&${monthRange(y, m)}&limit=50${from ? "&offset=" + from : ""}`);
  let l = await page(0); if (l.length === 50) l = l.concat(await page(50));
  for (const r of new Map(l.map((r) => [r.player.id, r])).values()) if (r.data.gained > 0) { const n = nameOf(r.player.displayName), e = o[n] ??= { name: n, v: 0, ac: [] }; e.v += r.data.gained; e.ac.push(r.player.displayName); }
  return Object.values(o).sort((a, b) => b.v - a.v);
});
const gainedBosses = async (ac, y, m) => {
  const o = {};
  for (const d of await Promise.all(ac.map((a) => missing(wom(`/players/${enc(a)}/gained?${monthRange(y, m)}`))))) for (const [k, b] of Object.entries(d?.data.bosses || {})) if (b.kills.gained > 0) { const e = o[k] ??= { m: k, kc: 0, h: 0 }; e.kc += b.kills.gained; e.h += Math.max(0, b.ehb.gained); }
  return Object.values(o).sort((a, b) => b.h - a.h);
};

/* Player of the month: half Discord, half in the game. Every part is compared with the best member
   of the month. The square root keeps one extreme number from deciding everything: half as much as
   the best still gives 71% of the points. Without voice totals, messages count for all of Discord. */
const POTM = { messages: 25, voiceHours: 25, dropPoints: 35, ehb: 15 };
function potmScores(d, ehb) {
  const W = d.voice ? POTM : { ...POTM, messages: POTM.messages + POTM.voiceHours, voiceHours: 0 }, E = Object.fromEntries(ehb.map((r) => [r.name, r.v]));
  const L = d.members.map((x) => ({ ...x, name: x.displayName, ehb: E[x.displayName] || 0 })), best = {};
  for (const k in W) best[k] = Math.max(1, ...(k === "ehb" ? ehb.map((r) => r.v) : L.map((x) => x[k])));
  for (const x of L) { x.share = {}; x.score = 0; for (const k in W) { x.share[k] = x[k] / best[k]; x.score += W[k] * Math.sqrt(x.share[k]); } }
  // At least one drop with another clan member is needed, unless nobody has one yet
  const ok = L.filter((x) => x.clanDrops);
  return (ok.length ? ok : L).sort((a, b) => b.score - a.score);
}
const playerOfMonth = (y, m) => Promise.all([api(`/monthactivity?month=${y}-${String(m + 1).padStart(2, "0")}`), gained("ehb", y, m)]).then(([d, e]) => ({ voice: d.voice, list: potmScores(d, e) }));

// The approved drops of one member in a month, with diary carries and events. The newest 300 are on the page already, a busy month needs more
async function monthDrops(name, y, m) {
  const a = Date.UTC(y, m, 1), b = Date.UTC(y, m + 1, 1); let l = await newDrops();
  if (l.length && Math.min(...l.map((d) => d.t)) > a) l = await cached("drops1500", 10, async () => rows(await json(API + "/drops?per_page=1500")).map(smallDrop));
  return l.filter((d) => d.t >= a && d.t < b && d.st === "APPROVED" && d.who.includes(name));
}
// Small facts about the player of the month: [title, text, item icon]. Text may hold names, so the page fills them in
function potmFacts(p, D, B, y, m) {
  const F = [], hours = (Math.min(Date.now(), Date.UTC(y, m + 1, 1)) - Date.UTC(y, m, 1)) / 36e5, item = (d) => d.notes.replace(/\s*\(.*\)$/, "");
  const isDiary = (d) => /diary|\bpb\b/i.test(d.notes), diaries = D.filter(isDiary).length; // their value is not GP
  const by = D.filter((d) => !isDiary(d) && !/%/.test(d.notes)).sort((a, b) => b.v - a.v), mates = {}, days = {}, clan = by.filter((d) => d.who.length > 1);
  for (const d of D) { for (const n of d.who) if (n !== p.name && userOf(n)) mates[n] = (mates[n] || 0) + 1; const k = new Date(d.t).toDateString(); (days[k] ??= []).push(d); }
  const mate = Object.entries(mates).sort((a, b) => b[1] - a[1])[0], lucky = Object.values(days).sort((a, b) => b.length - a.length)[0], small = by.at(-1) || {}, party = [...clan].sort((a, b) => b.who.length - a.who.length)[0], loot = sum(clan, (d) => d.v);
  if (by[0]?.v) F.push({ t: "Best drop", x: item(by[0]), v: by[0].v * 1e6, icon: itemId(by[0].notes) });
  if (mate?.[1] > 1) F.push({ t: "Partner in crime", who: mate[0], x: `${mate[1]} times on the same drop or diary` });
  if (B[0]) F.push({ t: "Can't stay away from", x: `${bossName(B[0].m)}, ${num(B[0].kc)} kills`, icon: bossIcon(B[0].m) });
  if (p.voiceHours >= 10) F.push({ t: "Lives in voice", x: `${Math.round(p.voiceHours / hours * 100)}% of the month, sleep included` });
  if (p.messages >= 200) F.push({ t: "Fast fingers", x: `A message every ${plural(Math.max(1, Math.round(hours * 60 / p.messages)), "minute")}, day and night` });
  if (p.ehb >= 5 && p.messages > p.ehb * 5) F.push({ t: "Talks more than bosses", x: `${num(Math.round(p.messages / p.ehb))} messages for every hour of bossing` });
  if (by.length > 2 && small.v > 0 && small.v < 20) F.push({ t: "Was proud of this one too", x: item(small), v: small.v * 1e6, icon: itemId(small.notes) });
  if (lucky?.length > 1) F.push({ t: "Lucky day", x: `${lucky.length} drops or diaries on ${date(lucky[0].t)}` });
  if (diaries) F.push({ t: "Diary duty", x: `${diaries} ${diaries === 1 ? "diary" : "diaries"} done` });
  if (party?.who.length > 2) F.push({ t: "Biggest party", x: `${party.who.length} people for one ${item(party)}`, icon: itemId(party.notes) });
  if (loot >= 100 && clan.length > 1) F.push({ t: "Good company", x: `${gp(loot * 1e6)} in drops with the clan` });
  return F;
}

/* ---------- Recent activity ---------- */
async function activityList() {
  const since = Date.now() - 14 * 864e5, L = [];
  const [d, p, r, w, f] = (await Promise.allSettled([newDrops(), pbs(), api("/rankChanges"), wom(`/groups/${GROUP}/achievements?limit=50`), rpPets(), users()])).map((x) => x.status === "fulfilled" ? x.value : null);
  if (!d && !p && !w) throw new Error("no activity");
  for (const x of d || []) {
    if (x.t < since || x.st !== "APPROVED" || /diary|\bpb\b/i.test(x.notes)) continue;
    const pet = isPet(x.notes); if (!pet && x.v < 40) continue;
    L.push({ k: pet ? "pet" : "drop", t: x.t, who: x.who, what: x.notes.replace(/\s*\(.*\)$/, ""), v: x.v * 1e6, icon: itemId(x.notes), d: x });
  }
  for (const x of f?.activities || []) { const t = Date.parse(x.createdAt.replace(" ", "T").replace(/(\.\d{3})\d*$/, "$1") + (/Z$/.test(x.createdAt) ? "" : "Z")); if (!(t > since)) continue;
    // Submitted too, so it is in the list already
    const w = nameOf(x.account?.username), n = x.enriched?.itemName; if (L.some((y) => y.k === "pet" && Math.abs(y.t - t) < 864e5 && y.who.includes(w) && petOf(y.what) === (petOf(n) || n))) continue;
    L.push({ k: "pet", t, who: [w], what: n, icon: x.data.itemId });
  }
  for (const x of p || []) if (x.ok && x.t > since) { const i = pbInfo(x.b); L.push({ k: "pb", t: x.t, who: x.who, what: i.n, time: pbTime(x.s), size: x.n, icon: bossIcon(i.m), url: x.img }); }
  const top = {};
  for (const x of w || []) {
    const t = Date.parse(x.createdAt), kc = / kills$/.test(x.name), xp = /^\d+m /.test(x.name), log = /Collections/.test(x.name);
    if (t < since || !((kc && x.threshold >= 500) || (xp && x.threshold >= 1e8) || log)) continue;
    const k = x.player.id + x.metric; if (top[k] && top[k].n >= x.threshold) continue;
    top[k] = { k: "mile", t, n: x.threshold, who: [nameOf(x.player.displayName)], m: kc ? "kc" : xp ? "xp" : "log", what: kc ? bossName(x.metric) : xp ? cap(x.metric) : "", icon: kc ? bossIcon(x.metric) : null };
  }
  L.push(...Object.values(top));
  // Only the last change of each member counts, and only when it went up
  const seen = new Set();
  for (const x of rows(r || [])) { if (seen.has(x.displayName)) continue; seen.add(x.displayName); const t = Date.parse(x.actionDate); if (t > since && x.rankId_after > x.rankId_before) L.push({ k: "rank", t, who: [x.displayName], what: cap(x.rank_after), rank: x.rank_after }); }
  return L.sort((a, b) => b.t - a.t);
}

/* ---------- Events ---------- */
// Made while testing the bingo site, so they are not real events
const TEST_EVENTS = [1, 3, 4];
const eventList = () => api("/bingo/events", 5).then((l) => l.filter((e) => !TEST_EVENTS.includes(e.id)).map((e) => ({ id: e.id, name: e.name.replace(/^Sanity /, "").replace(/\b[a-z]/g, (c) => c.toUpperCase()), start: Date.parse(e.start_date), end: Date.parse(e.end_date), wom: e.wom_id })).sort((a, b) => b.start - a.start));
// Finished events are saved in the archive folder, because working one out takes about 14 MB of data
const eventData = (id) => globalThis.ARCHIVE?.[id] ? Promise.resolve(ARCHIVE[id]) : cached("event" + id, 5, () => buildEvent(id));

// Boss names the bingo admins linked in the Builder: other names of one boss, and groups of bosses
const letters = (n) => String(n ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().replace(/^the (?=.)/, "").replace(/ /g, "");
function bossNames(links) {
  const ours = Object.fromEntries(links.filter((l) => !+l.is_group).map((l) => [letters(l.other_name), letters(l.boss_name)])), key = (n) => ours[letters(n)] ?? letters(n);
  const groups = links.filter((l) => +l.is_group).map((l) => [key(l.boss_name), key(l.other_name)]);
  return { key, groupsOf: (n) => groups.filter((g) => g[1] === key(n)).map((g) => g[0]), inGroup: (n) => groups.filter((g) => g[0] === key(n)).map((g) => g[1]) };
}
async function buildEvent(id) {
  const q = "?event_id=" + id, info = (await eventList()).find((e) => e.id === id);
  if (!info) throw new Error("No event " + id);
  const [, board0, set, ti, items, teams, members, snaps, rates, map, dr, all, comp, links] = await Promise.all([users(), api("/bingo/board_details/" + id), api("/bingo/board_settings/" + id), api("/bingo/tileitems" + q), api("/bingo/bossitems" + q), api("/bingo/teams" + q), api("/bingo/teammembers" + q), json(API + "/bingo/kc_snapshots" + q, 90), api("/bingo/bossehb" + q).then((l) => l.length ? l : api("/bingo/bossehb")), api("/bingo/boss_mapping"), api("/bingo/drops" + q), drops(), info.wom ? missing(wom("/competitions/" + info.wom)) : null, api("/bingo/boss_names").catch(() => [])]);
  const start = comp ? Date.parse(comp.startsAt) : info.start, end = comp ? Date.parse(comp.endsAt) : info.end;
  const board = [...board0].sort((a, b) => a.position - b.position), at = Object.fromEntries(board.map((t, i) => [t.id, i])), subm = Object.fromEntries(all.map((d) => [d.id, d.t]));
  const byItem = {}; for (const i of items) byItem[normDrop(i.item)] = { ip: +i.itemPoints || 0, h: +i.hoursToGetDrop || 0, boss: i.bossName };

  // Who is in which team: the team list of the bingo site, and WiseOldMan for everybody missing there
  const site = {}, evName = {};
  for (const m of members) for (const n of [m.displayName, m.rsn, m.mainRSN, m.altRSN, m.alt2RSN]) if (n) { site[normName(n)] ??= m.team_id; evName[normName(n)] ??= m.displayName; }
  const womTeam = {}, votes = {};
  for (const p of comp?.participations || []) { const t = site[normName(p.player.displayName)]; if (t) { const v = votes[p.teamName] ??= {}; v[t] = (v[t] || 0) + 1; } }
  const teamName = Object.fromEntries(Object.entries(votes).map(([n, v]) => [n, +Object.entries(v).sort((a, b) => b[1] - a[1])[0][0]]));
  for (const p of comp?.participations || []) if (teamName[p.teamName]) womTeam[normName(p.player.displayName)] = teamName[p.teamName];
  const person = (n) => userOf(n) || userOf(evName[normName(n)]);
  const teamOf = (n) => { const k = normName(n); if (womTeam[k]) return womTeam[k]; for (const r of person(n)?.rsns || []) if (womTeam[normName(r)]) return womTeam[normName(r)]; return site[k] || site[normName(person(n)?.displayName)]; };

  // On a Levels board a drop only counts for the level a team is on, and the server knows which
  const levels = set.board_type === "levels", lvOn = {}, had = new Set();
  if (levels) for (const t of (await json(API + "/plugin/bingo" + q)).teams) for (const k in t.progress) for (const x of t.progress[k].drops) if (k in at) (lvOn[x.id] ??= []).push(at[k]);

  // Drops, and the tiles they count for
  const D = dr.map((d) => ({ d, t: subm[d.Id] ?? Date.parse(d.reviewedDate) })).filter((x) => x.t >= start && x.t <= end + 36e5).sort((a, b) => a.t - b.t).map(({ d, t }) => {
    const k = normDrop(d.notes), team = teamOf(d.submitter), ip = byItem[k]?.ip || 0;
    let on = levels ? lvOn[d.Id] || [] : [...new Set(ti.filter((x) => normDrop(x.dropName) === k && x.tileId in at).map((x) => at[x.tileId]))];
    // A Set tile takes every item once
    on = on.filter((i) => { const s = [team, i, k].join("|"); return board[i].tileType !== "Set" || (!had.has(s) && had.add(s)); });
    const tp = sum(on, (i) => { const b = board[i], need = +b.dropOrPointReq || 1; return b.tileType === "Points" ? ip / need * b.points : b.tileType === "KC" ? 0 : b.points / need; });
    return { t, team, who: list(d.member_names), by: d.submitter, item: d.notes, icon: itemId(d.notes), tiles: on, ip, tp, url: /discord/.test(d.imageUrl) ? "" : d.imageUrl || "", id: d.Id, h: byItem[k]?.h || 0, v: +d.value || 0 };
  });

  // Hours from kills, with the rates of the bingo site
  const rate = {}; for (const r of rates) if (snake(r.boss)) rate[snake(r.boss)] = +r.ehb || 0;
  const NM = bossNames(links), rate2 = {}; for (const r of rates) rate2[NM.key(r.boss)] ??= +r.ehb || 0;
  const mapped = (m) => map.find((x) => normName(x.wom_metric) === normName(m))?.boss_name;
  const perHour = (m) => rate[m] ?? rate[snake(mapped(m))] ?? [m, mapped(m)].filter(Boolean).map(NM.key).concat(NM.groupsOf(m)).map((k) => rate2[k]).find((x) => x != null) ?? 0;
  const fin = snaps.at(-1)?.kc || {}, over = snaps.length > 5;
  const hours = (kc) => { const o = Object.fromEntries(teams.map((t) => [t.id, 0])); for (const [r, row] of Object.entries(kc)) { const t = teamOf(r); if (t in o) for (const m in row) { const q2 = perHour(m); if (q2) o[t] += row[m] / q2; } } return o; };
  const STEP = 96, ts = over ? Array.from({ length: STEP + 1 }, (_, i) => start + (end - start) * i / STEP) : [end], series = Object.fromEntries(teams.map((t) => [t.id, []]));
  let si = 0, cur = over ? {} : fin;
  for (const t of ts) { if (over) while (si < snaps.length && Date.parse(snaps[si].time) <= t) cur = snaps[si++].kc; const o = hours(cur); for (const k in series) series[k].push(r1(o[k])); }

  // Players: main and alts together
  const P = {}, pl = (n) => { const k = person(n)?.displayName || n; return P[k] ??= { name: k, team: teamOf(n), ehb: 0, pts: 0, drops: 0, b: {} }; };
  for (const [r, row] of Object.entries(fin)) { const p = pl(r); for (const m in row) { const q2 = perHour(m); if (q2 && row[m] > 0) { const h = row[m] / q2, e = p.b[m] ??= { kc: 0, h: 0 }; p.ehb += h; e.kc += row[m]; e.h += h; } } }
  for (const d of D) { const w = d.who.length ? d.who : [d.by]; for (const n of w) { const p = pl(n); p.team ??= d.team; p.drops++; p.pts += d.tp / w.length; } }
  const top = (b) => Object.entries(b).sort((x, y) => y[1].h - x[1].h);
  const players = Object.values(P).filter((p) => p.team && (p.ehb || p.drops || site[normName(p.name)])).map((p) => ({ name: p.name, team: p.team, ehb: r1(p.ehb), pts: r1(p.pts), drops: p.drops, in: !!(p.ehb || site[normName(p.name)]), top: top(p.b).slice(0, 4).map(([m, v]) => ({ m, kc: v.kc, h: r1(v.h) })), nb: Object.keys(p.b).length })).sort((a, b) => b.pts - a.pts);

  // When each team finished each tile
  const compl = [];
  for (const t of teams) board.forEach((b, i) => { if (b.tileType === "KC") return; let s = 0; for (const d of D) if (d.team === t.id && d.tiles.includes(i)) { s += b.tileType === "Points" ? d.ip : 1; if (s >= b.dropOrPointReq) { compl.push({ t: d.t, team: t.id, i, id: d.id }); break; } } });
  compl.sort((a, b) => a.t - b.t);
  const score = teams.map((t) => { const c = compl.filter((x) => x.team === t.id); return { id: t.id, name: t.name, pts: sum(c, (x) => +board[x.i].points || 0), done: c.length, drops: D.filter((d) => d.team === t.id).length, ehb: series[t.id].at(-1) || 0, cap: t.captain_name, co: t.cocaptain_name, members: players.filter((p) => p.in && p.team === t.id).length }; }).sort((a, b) => b.pts - a.pts);

  // Luck: hours at the boss, against the hours their drops normally take
  const kcAt = (t) => { let k = snaps[0]?.kc || {}; for (const x of snaps) { if (Date.parse(x.time) > t + 3e5) break; k = x.kc; } return k; };
  const metrics = (b) => { const ks = [NM.key(b), ...NM.inGroup(b)]; return [...new Set([...map.filter((x) => normName(x.boss_name) === normName(b) || ks.includes(NM.key(x.boss_name)) || ks.includes(NM.key(x.wom_metric))).map((x) => x.wom_metric), ...(snake(b) === "delve" ? ["doom_of_mokhaiotl"] : []), snake(b)])]; };
  const luck = teams.map((t) => ({ team: t.id, rows: board.map((b, i) => {
    const fc = compl.find((c) => c.team === t.id && c.i === i), cut = over && fc ? fc.t : end + 36e5, kc = over && fc ? kcAt(cut) : fin, by = {};
    for (const x of ti) if (x.tileId === b.id) { const e = byItem[normDrop(x.dropName)]; if (e?.h) (by[e.boss] ??= new Set()).add(e.h + "|" + normDrop(x.dropName)); }
    let exp = 0, h = 0;
    for (const bs in by) { let H = 0; for (const m of metrics(bs)) { const q2 = perHour(m); if (q2) for (const [r, row] of Object.entries(kc)) if (row[m] && teamOf(r) === t.id) H += row[m] / q2; } h += H; for (const x of by[bs]) exp += H / parseFloat(x); }
    const got = D.filter((d) => d.team === t.id && d.t <= cut && d.tiles.includes(i) && d.h).length;
    return { i, exp: Math.round(exp * 100) / 100, got, h: r1(h), due: r1(exp > 0 ? got * h / exp : 0), done: !!fc };
  }).filter((x) => x.h > 0) }));

  const tot = {}; for (const p of Object.values(P)) for (const m in p.b) { const e = tot[m] ??= { h: 0, kc: 0 }; e.h += p.b[m].h; e.kc += p.b[m].kc; }
  const bosses = top(tot).map(([m, v]) => ({ m, h: r1(v.h), kc: v.kc })), per = {}; for (const d of D) { const h = Math.floor((d.t - start) / 36e5); per[h] = (per[h] || 0) + 1; }
  const busy = Object.entries(per).sort((a, b) => b[1] - a[1])[0], grind = Object.values(P).filter((p) => p.team).flatMap((p) => Object.entries(p.b).map(([m, v]) => ({ who: p.name, m, kc: v.kc, h: r1(v.h) }))).sort((a, b) => b.h - a.h)[0], most = [...players].sort((a, b) => b.nb - a.nb)[0], val = [...D].sort((a, b) => b.v - a.v)[0];
  return {
    id, name: info.name, start, end, cols: +set.grid_cols || 5, levels, over, ts, series, teams: score, players, compl, luck,
    tiles: board.map((b) => { const m = tileBoss(b.task_name); return { n: b.hidden ? "Level " + Math.ceil(b.position / (+set.grid_cols || 5)) : b.task_name, type: b.tileType, need: +b.dropOrPointReq || 1, pts: +b.points || 0, d: b.hidden ? "Not revealed yet" : b.description, img: b.image_url || null, m, ic: (m && bossIcon(m)) || itemId((b.items || [])[0] || "") }; }),
    drops: D.map(({ tp, h, ...d }) => d), bosses: bosses.slice(0, 10), nBoss: bosses.length, totH: r1(sum(bosses, (b) => b.h)), totKc: sum(bosses, (b) => b.kc),
    fun: { busy: busy ? { h: +busy[0], n: busy[1] } : null, grind, most: most?.nb ? { who: most.name, n: most.nb } : null, first: compl[0], last: compl.at(-1), val: val ? { who: val.who, item: val.item, icon: val.icon, v: val.v, url: val.url } : null },
  };
}

/* ---------- Hall of fame ---------- */
const HOF_ALIAS = { meryem: "meryam", valiim: "valiiim", peassy: "peasyy", t0fi: "tofi", badbishkim: "badbitchkim", guzzleme: "guzzle", dinkleberg: "dinkle", realitysgod: "reality", gucciclogs: "gucci" };
const hofKey = (n) => { const k = String(n).toLowerCase().replace(/[^a-z0-9]/g, ""); return HOF_ALIAS[k] || k; };
const winners = () => api("/bingowinners", 60).then((l) => l.map((w) => { let [n, d] = w.bingoName.trim().replace(/^Sanity /, "").split(" - "); if (!d) { d = n.match(/\d{4}$/)?.[0] || ""; n = n.replace(/ \d{4}$/, ""); } return { id: w.bingoId, n, d, team: (w.teamName || "").trim(), who: list(w.participants) }; }));
function winTally(l) {
  const m = {};
  for (const w of l) for (const k of new Set(w.who.map(hofKey))) { const e = m[k] ??= { k, names: {}, wins: [] }; const n = w.who.find((x) => hofKey(x) === k); e.names[n] = (e.names[n] || 0) + 1; e.wins.push(w); }
  return Object.values(m).map((e) => ({ name: Object.entries(e.names).sort((a, b) => b[1] - a[1])[0][0], v: e.wins.length, wins: e.wins, k: e.k })).sort((a, b) => b.v - a.v || a.name.localeCompare(b.name));
}

/* ---------- Awards on a profile ---------- */
// From the events with full data. L: [{ e: event, p: the member in it, t: their team }]. An award that doesn't apply is left out
function eventAwards(name, L) {
  const A = [], k = normName(name), me = (d) => (d.who.length ? d.who : [d.by]).some((w) => normName(nameOf(w)) === k), mates = {}, days = {};
  const D = L.flatMap(({ e }) => e.drops.filter(me).map((d) => ({ ...d, e }))), add = (t, x, y, icon) => A.push({ t, x, y, icon });
  for (const d of D) { const g = new Date(d.t).toDateString(); (days[g] ??= []).push(d); for (const w of d.who) if (normName(nameOf(w)) !== k) mates[nameOf(w)] = (mates[nameOf(w)] || 0) + 1; }
  const grind = L.filter((x) => x.p.top[0]).map((x) => ({ ...x.p.top[0], e: x.e })).sort((a, b) => b.h - a.h)[0], best = [...D].sort((a, b) => b.v - a.v)[0], mate = Object.entries(mates).sort((a, b) => b[1] - a[1])[0], roll = Object.values(days).sort((a, b) => b.length - a.length)[0];
  const done = L.flatMap(({ e }) => e.compl.filter((c) => D.some((d) => d.e === e && d.id === c.id)).map((c) => ({ c, e }))), most = [...L].sort((a, b) => b.p.nb - a.p.nb)[0];
  const share = L.map(({ e, p, t }) => ({ e, t, v: p.pts / (sum(e.players.filter((q) => q.team === p.team), (q) => q.pts) || 1) })).sort((a, b) => b.v - a.v)[0];
  const first = L.find(({ e }) => e.drops[0] && me(e.drops[0])), late = D.map((d) => ({ d, m: Math.round((d.e.end - d.t) / 6e4) })).filter((x) => x.m >= 0 && x.m <= 60).sort((a, b) => a.m - b.m)[0];
  if (grind) add("Longest grind", `${num(grind.kc)} ${bossName(grind.m)}`, `${dec(grind.h)} hours, ${grind.e.name}`, bossIcon(grind.m));
  if (best?.v > 0) add("Best drop", best.item, `${gp(best.v * 1e6)}, ${best.e.name}`, best.icon);
  if (mate?.[1] > 1) A.push({ t: "Partner in crime", who: mate[0], y: `${mate[1]} drops together` });
  if (done.length) add("Tile finisher", `Finished ${plural(done.length, "tile")}`, done.length === 1 ? `${done[0].e.tiles[done[0].c.i].n}, ${done[0].e.name}` : "With the last drop that was needed", done[0].e.tiles[done[0].c.i].ic);
  if (share?.v >= .12) add("Backbone", `${Math.round(share.v * 100)}% of the points`, `${share.t.name}, ${share.e.name}`);
  if (most?.p.nb >= 8) add("Seen it all", `${most.p.nb} different bosses`, most.e.name);
  if (roll?.length > 2) add("On a roll", `${roll.length} drops in one day`, date(roll[0].t));
  if (first) add("First of all", first.e.drops[0].item, `First drop of ${first.e.name}`, first.e.drops[0].icon);
  if (late) add("Buzzer beater", late.d.item, `${plural(late.m, "minute")} before the end of ${late.d.e.name}`, late.d.icon);
  return A.slice(0, 8);
}

/* ---------- Collection log ---------- */
// Clan drops for an item in the log. Raid items also match their nicknames, such as "ances hat".
let matcher = null;
const loadMatcher = () => api("/clog/config", 60).then((c) => { const m = new Map(), raid = {}; for (const r of c.raids) for (const i of r.items) { m.set(words(i), i); raid[i] = r.key; } for (const a of c.aliases || []) if (!m.has(words(a.alias))) m.set(words(a.alias), a.item_name); matcher = { raid, l: [...m].sort((a, b) => b[0].length - a[0].length), seen: new Map(), raids: c.raids }; return matcher; });
function raidItems(notes) {
  if (matcher.seen.has(notes)) return matcher.seen.get(notes);
  const pet = onlyPet(notes); if (pet) { const s = new Set(matcher.raid[pet] ? [pet] : []); matcher.seen.set(notes, s); return s; }
  let t = ` ${words(notes)} `; const o = new Set();
  for (const [k, i] of matcher.l) { const q = ` ${k} `; if (t.includes(q)) { if (matcher.raid[i]) o.add(i); t = t.split(q).join(" | "); } }
  matcher.seen.set(notes, o); return o;
}
const counts = (d) => d.st === "APPROVED" || (d.st === "SUBMITTED" && Date.now() - d.t < 7 * 864e5);
const memberDrops = (all, name) => { const k = normName(name); return all.filter((d) => counts(d) && (d.who.length ? d.who : [d.by]).some((w) => normName(w) === k)); };
function dropsOfItem(mine, item) {
  if (PETS.has(item)) return mine.filter((d) => petOf(d.notes) === item || (matcher && raidItems(d.notes).has(item)));
  const r = matcher && [...raidItems(item)][0]; if (r) return mine.filter((d) => raidItems(d.notes).has(r));
  const k = ` ${words(item.replace(/\(.*\)/, ""))} `; return mine.filter((d) => ` ${words(d.notes)} `.includes(k));
}
