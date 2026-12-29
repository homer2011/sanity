// The bingo draft: reading the signup sheet and finding the right member.

// RuneScape sees a space, _ and - as the same; capitals don't matter.
export const normRsn = (x) =>
  String(x ?? '').replace(/[\s_-]+/g, ' ').trim().toLowerCase()
// "Jay`" and "jay", "T hea" and "Thea": only letters and numbers. Names in
// other scripts or with only symbols keep what they have.
export const compact = (x) => {
  const s = String(x ?? '').normalize('NFKC').toLowerCase()
  return s.replace(/[^\p{L}\p{N}]+/gu, '') || s.trim()
}

// The accounts a member has set with /changersn, with the free places.
const SLOTS = [['mainRSN', 'Main'], ['altRSN', 'Alt'], ['alt2RSN', 'Alt 2']]
const isRsn = (x) => !!x && !!String(x).trim() && !/^(add alt.*|none|n\/a|remove|no ironmen)$/i.test(String(x).trim())
export const rsnsOf = (user) => SLOTS.map(([k]) => user?.[k]).filter(isRsn)
export const freeSlots = (user) => SLOTS.filter(([k]) => !isRsn(user?.[k])).map(([, name]) => name)

// ---------- Reading the sheet ----------

// Text copied from Google Sheets or Excel: tabs between cells, and quotes
// around cells with line breaks.
export function parseCells(text) {
  const rows = []
  let row = []
  let cell = ''
  let quoted = false
  const s = String(text ?? '').replace(/\r\n?/g, '\n')
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (quoted) {
      if (c !== '"') cell += c
      else if (s[i + 1] === '"') {
        cell += '"'
        i++
      } else quoted = false
    } else if (c === '"' && cell === '' && closes(s, i)) quoted = true
    else if (c === '\t') {
      row.push(cell)
      cell = ''
    } else if (c === '\n') {
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else cell += c
  }
  row.push(cell)
  rows.push(row)
  return rows.map((r) => r.map((x) => x.trim()))
}

// A cell can also just start with a quote ("best" bingo). It only wraps the
// cell when its closing quote is followed by a new cell, a new row or the end.
function closes(s, start) {
  for (let i = start + 1; i < s.length; i++) {
    if (s[i] !== '"') continue
    if (s[i + 1] === '"') i++
    else return i + 1 >= s.length || s[i + 1] === '\t' || s[i + 1] === '\n'
  }
  return false
}

const COLUMNS = [
  ['name', null, (h) => /nickname|discord name|display ?name/.test(h)],
  ['rsn', null, (h) => /\brsn\b/.test(h)],
  ['hours', null, (h) => /how many hours|^hours/.test(h)],
  ['captain', null, (h) => /^captain/.test(h)],
  ['signedAt', null, (h) => /^timestamp/.test(h)],
  ['', 'Account type', (h) => /^account type/.test(h)],
  ['', 'Missing gear', (h) => /missing gear/.test(h)],
  ['', 'Holding back', (h) => /holding you back/.test(h)],
  ['', 'Likes', (h) => /content preferences/.test(h)],
  ['', 'Alts', (h) => /using alts/.test(h)],
  ['', 'About the alts', (h) => /number of alts/.test(h)],
  ['', 'Lives in', (h) => /^where/.test(h)],
  ['', 'Anything else', (h) => /^anything else/.test(h)],
  ['', 'Paid to', (h) => /^paid who/.test(h)],
  ['', 'Paid', (h) => /^paid/.test(h)],
  ['', 'Update', (h) => /^updates?/.test(h)],
]
// The order of the form, for a copy without the top row (from the timestamp on)
const FORM = ['timestamp', 'nickname', 'rsn', 'account type', 'missing gear', 'how many hours', 'holding you back',
  'content preferences', 'using alts', 'number of alts', 'where', 'captain', 'anything else', 'paid', 'paid who']
const DATE = /^\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}\b/

/** The signups in a pasted sheet: { signups, error }. */
export function readSheet(text) {
  const rows = parseCells(text).filter((r) => r.some(Boolean))
  if (!rows.length) return { signups: [], error: '' }
  const low = (r) => r.map((h) => h.toLowerCase().replace(/\s+/g, ' ').trim())
  let head = rows.findIndex((r) => {
    const h = low(r)
    return COLUMNS[0][2](h.find((x) => COLUMNS[0][2](x)) ?? '') && h.some((x) => COLUMNS[1][2](x))
  })
  let headers
  if (head >= 0) headers = low(rows[head])
  else {
    const at = rows[0].findIndex((c) => DATE.test(c))
    if (at < 0) {
      return { signups: [], error: 'I can’t find the columns. Copy the sheet together with its top row (the questions).' }
    }
    headers = [...Array(at).fill('updates'), ...FORM]
  }
  const used = new Set()
  const columns = headers.map((h, i) => {
    const found = COLUMNS.find(([key, label, test]) => test(h) && !used.has(key || label))
    if (found) {
      used.add(found[0] || found[1])
      return { key: found[0], label: found[1] }
    }
    return { key: '', label: h ? (head >= 0 ? rows[head][i].split('\n')[0].slice(0, 40) : '') : '' }
  })
  const signups = []
  for (const r of rows.slice(head + 1)) {
    const s = { name: '', rsn: '', hours: '', captain: '', signedAt: '', details: [] }
    r.forEach((v, i) => {
      const c = columns[i]
      if (!c || !v) return
      if (c.key) s[c.key] = v
      else if (c.label && !(c.label === 'Paid' && /^false$/i.test(v))) {
        s.details.push([c.label, c.label === 'Paid' && /^true$/i.test(v) ? 'Yes' : v.replace(/ \(Disclaimer:.*\)$/i, '')])
      }
    })
    if (s.name || s.rsn) signups.push({ ...s, name: s.name || s.rsn })
  }
  return { signups, error: signups.length ? '' : 'There are no signups in this text.' }
}

// ---------- Finding the member ----------

// How much two names look alike, 0 to 1 (letters to change, or one inside the other).
export function likeness(a, b) {
  const x = compact(a)
  const y = compact(b)
  if (!x || !y) return 0
  if (x === y) return 1
  const row = Array.from({ length: y.length + 1 }, (_, i) => i)
  for (let i = 1; i <= x.length; i++) {
    let left = i
    let diag = i - 1
    row[0] = i
    for (let j = 1; j <= y.length; j++) {
      const next = Math.min(row[j] + 1, left + 1, diag + (x[i - 1] === y[j - 1] ? 0 : 1))
      diag = row[j]
      row[j] = left = next
    }
  }
  const edit = 1 - row[y.length] / Math.max(x.length, y.length)
  const [short, long] = x.length < y.length ? [x, y] : [y, x]
  const inside = short.length >= 3 && long.includes(short) ? 0.6 + (0.35 * short.length) / long.length : 0
  return Math.max(edit, inside)
}

/**
 * Who signed up? { user, suggestions: [{ user, why }] }. `user` only when the
 * Discord name fits exactly one member; otherwise the best guesses.
 */
export function findMember(signup, users) {
  const exact = users.filter((u) => u.displayName?.trim().toLowerCase() === signup.name.trim().toLowerCase())
  const same = exact.length ? exact : users.filter((u) => compact(u.displayName) === compact(signup.name))
  const rsn = compact(signup.rsn)
  // Two members with the same name: the account decides
  const sure = same.length > 1 ? same.filter((u) => rsn && rsnsOf(u).some((r) => compact(r) === rsn)) : same
  if (sure.length === 1) return { user: sure[0], suggestions: [] }
  const scored = users
    .map((user) => {
      const owns = rsn && rsnsOf(user).some((r) => compact(r) === rsn)
      const name = likeness(signup.name, user.displayName)
      const other = Math.max(0, ...rsnsOf(user).map((r) => likeness(signup.name, r)), likeness(signup.rsn, user.displayName))
      const why = owns ? `has the account ${signup.rsn}` : name >= other ? 'name looks like it' : 'account looks like it'
      return { user, why, score: (owns ? 2 : 0) + Math.max(name, other * 0.95) }
    })
    .filter((s) => s.score >= 0.6)
    .sort((a, b) => b.score - a.score)
  return { user: null, suggestions: scored.slice(0, 4).map(({ user, why }) => ({ user, why })) }
}

/**
 * Is the account in the member's list? { ok } | { ok: false, almost, owner }.
 * almost = the same letters written differently ("Jell a" / "Jella"),
 * owner = another member who has this account.
 */
export function checkRsn(rsn, user, users) {
  if (!rsn) return { ok: false, empty: true }
  if (user && rsnsOf(user).some((r) => normRsn(r) === normRsn(rsn))) return { ok: true }
  const almost = user && rsnsOf(user).find((r) => compact(r) === compact(rsn))
  const owner = users.find((u) => u.userId !== user?.userId && rsnsOf(u).some((r) => normRsn(r) === normRsn(rsn)))
  return { ok: false, almost: almost || null, owner: owner || null }
}

/** The text to paste in Discord: who still has to add which account. */
export function rsnMessage(missing) {
  if (!missing.length) return ''
  return [
    'You signed up for the bingo with an account that is not in your account list yet. Please add it with `/changersn`:',
    ...missing.map(({ user, rsn }) => {
      const free = freeSlots(user)
      return `<@${user.userId}> add \`${rsn}\`${free.length ? ` as ${free[0]}` : ' (your Main, Alt and Alt 2 are all in use, so replace one)'}`
    }),
  ].join('\n')
}

// ---------- The newest pick ----------

const num = (n) => Math.round(Number(n)).toLocaleString('en-US')
const bossName = (metric) =>
  metric.split('_').map((w) => (/^(of|the)$/.test(w) ? w : w[0].toUpperCase() + w.slice(1))).join(' ').replace(/^the /, 'The ')

// What the clan's API has stored of RuneProfile, or RuneProfile itself when that gives no answer
async function runeProfile(rsns) {
  const ask = async (url) => {
    const r = await fetch(url, { signal: AbortSignal.timeout(10000) })
    if (!r.ok) throw Object.assign(new Error(String(r.status)), { status: r.status })
    return r.json()
  }
  for (const rsn of rsns) {
    const id = encodeURIComponent(rsn)
    const data = await ask(`/api/runeprofile/account/${id}`)
      .then((d) => d.full)
      .catch(() => ask(`https://api.runeprofile.com/v1/accounts/${id}/full`))
      .catch(() => null)
    if (data) return { rsn, data }
  }
  return null
}

async function firstFound(url, rsns) {
  for (const rsn of rsns) {
    try {
      const r = await fetch(url + encodeURIComponent(rsn), { signal: AbortSignal.timeout(8000) })
      if (r.ok) return { rsn, data: await r.json() }
    } catch {
      /* too slow or not reachable: go without it */
    }
  }
  return null
}

/** Everything nice to know about a player: { facts: [[label, value]], profile, character }.
    `character` is the account to draw. */
export async function playerFacts(rsn, user) {
  const rsns = [...new Set([rsn, ...rsnsOf(user)].filter(Boolean))].slice(0, 3)
  const [wom, rp] = await Promise.all([
    firstFound('https://api.wiseoldman.net/v2/players/', rsns),
    runeProfile(rsns),
  ])
  const facts = []
  const add = (label, value) => value && facts.push([label, value])
  const bosses = Object.values(wom?.data?.latestSnapshot?.data?.bosses ?? {}).sort((a, b) => b.ehb - a.ehb)
  if (bosses[0]?.ehb > 0) add('Most time on a boss', `${bossName(bosses[0].metric)}, ${num(bosses[0].ehb)} EHB`)
  const most = [...bosses].sort((a, b) => b.kills - a.kills)[0]
  if (most?.kills > 0) add('Most kills', `${num(most.kills)} ${bossName(most.metric)}`)
  if (wom?.data?.ehb >= 1) add('Total EHB', `${num(wom.data.ehb)} hours`)
  const log = rp?.data?.collectionLog
  if (log?.obtained) add('Collection log', `${num(log.obtained)} of ${num(log.total)}`)
  add('Combat achievements', rp?.data?.combatAchievementTierReached)
  if (rp) add('Total level', num(rp.data.skills.reduce((sum, s) => sum + s.level, 0)))
  if (Number(user?.points) > 0) add('Clan points', num(user.points))
  if (Number(user?.diaryPoints) > 0) add('Diary points', num(user.diaryPoints))
  add('Clan rank', user?.rank_name)
  const joined = user?.joinDate ? new Date(user.joinDate) : null
  if (joined && !Number.isNaN(+joined)) add('In Sanity since', joined.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }))
  return { facts, profile: rp ? `https://www.runeprofile.com/${encodeURIComponent(rp.rsn)}` : null, character: rp?.rsn ?? null }
}

/** `count` facts in a random order that is the same for everybody watching. */
export function pickFacts(facts, seed, count = 4) {
  const list = [...facts]
  let x = (Number(seed) * 2654435761) % 4294967296 || 1
  for (let i = list.length - 1; i > 0; i--) {
    x = (x * 1664525 + 1013904223) % 4294967296
    const j = x % (i + 1)
    ;[list[i], list[j]] = [list[j], list[i]]
  }
  return list.slice(0, count)
}
