// Shared helpers reproduced from the original bundle's scoring/matching logic.

import { bossKey, groupsOf, tileMetrics } from './bossNames.js'

// Normalize a drop/item name for matching (original helper `Ke`).
export function normDrop(x) {
  return (x || '')
    .toLowerCase()
    .replace(/['’‘´]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

// Normalize a name/boss for matching (original helper `$e`). Also strips the
// trailing `*` that marks trial members in drop submissions.
export function normName(x) {
  return (x || '')
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\*/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

// The picture of a drop, or null when it doesn't work (then the page shows the drop's number).
// Links to pictures on Discord work for 24 hours, and "ex" is when they stop.
export function proofLink(drop, now = Date.now()) {
  const { imageUrl } = drop
  if (!/^https?:\/\//.test(imageUrl || '') || /discord\.com\/channels/.test(imageUrl)) return null
  const onDiscord = /^https:\/\/(cdn|media)\.discordapp\.(com|net)\//.test(imageUrl || '')
  const expires = parseInt((imageUrl || '').match(/[?&]ex=([0-9a-f]+)/i)?.[1] || '0', 16) * 1000
  return onDiscord && expires <= now ? null : imageUrl
}

// Split a comma-separated string into a unique trimmed array (original `kr`).
// Strips the trailing `*` used to mark trial members.
export function splitList(x) {
  if (!x) return []
  return Array.from(
    new Set(
      x
        .split(',')
        .map((s) => s.trim().replace(/\*+/g, ''))
        .filter(Boolean),
    ),
  )
}

// Build a normalized item-name -> itemPoints map from boss items.
export function buildItemPointsMap(bossItems) {
  const map = {}
  for (const it of bossItems || []) {
    if (it.item) map[normDrop(it.item)] = Number(it.itemPoints) || 0
  }
  return map
}

// Which tiles does a drop match, and how many tile-points does it contribute?
// (original `Jr`) — Unique/KC tiles: (1 / requirement) * points;
// Points tiles: (itemPoints / requirement) * points.
// `allowed` (optional Set of tile ids): on Levels boards, the tiles the drop
// actually counts for (see lib/levels.js); other tiles are skipped.
export function computeDropTiles(notes, tileItems, board, itemPointsMap, allowed) {
  const note = normDrop(notes)
  const tileIds = []
  const tileNames = []
  let tilePoints = 0

  for (const ti of tileItems || []) {
    if (normDrop(ti.dropName) !== note) continue
    const tile = (board || []).find(
      (t) => t.tile_id === ti.tileId || t.id === ti.tileId,
    )
    if (!tile) continue

    const id = tile.tile_id ?? tile.id
    if (allowed && !allowed.has(id)) continue
    if (!tileIds.includes(id)) {
      tileIds.push(id)
      tileNames.push(tile.text ?? tile.task_name ?? '')
    }

    const req = Number(tile.dropOrPointReq) || 1
    const pts = Number(tile.points) || 0
    if (tile.tileType === 'Points') {
      const ip = itemPointsMap[note] || 0
      tilePoints += (ip / req) * pts
    } else if (tile.tileType === 'Unique' || tile.tileType === 'Set') {
      // One drop counts as 1/requirement of the tile. (KC tiles get no drop
      // contribution — they complete via boss KC.)
      tilePoints += (1 / req) * pts
    }
  }

  return { tileIds, tileNames, tilePoints }
}

// Split a drop's tile points evenly across the credited members (original `uu`).
// `allowed`: see computeDropTiles.
export function computeDropAllocation(
  notes,
  submitter,
  memberNames,
  tileItems,
  board,
  itemPointsMap,
  allowed,
) {
  const members = splitList(memberNames)
  const { tilePoints } = computeDropTiles(notes, tileItems, board, itemPointsMap, allowed)
  const perMember =
    members.length > 0 ? tilePoints / members.length : tilePoints
  return { members, tilePoints, perMember }
}

// Normalized displayName / RSN -> team_id. Drops belong to the team of their
// submitter, and drops carry display names.
export function buildNameToTeam(members) {
  const map = {}
  for (const m of members || []) {
    for (const n of [m.displayName, m.rsn, m.mainRSN, m.altRSN, m.alt2RSN]) {
      if (n) map[normName(n)] = m.team_id
    }
  }
  return map
}

// Build a normalized-RSN -> team_id lookup from team members.
export function buildRsnToTeam(members) {
  const map = {}
  for (const m of members || []) {
    for (const r of [m.rsn, m.mainRSN, m.altRSN, m.alt2RSN]) {
      if (r) map[normName(r)] = m.team_id
    }
  }
  return map
}

// Format a boss key like "general_graardor" as a title "General Graardor".
export function titleCaseBoss(key) {
  return (key || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

export function formatDate(value) {
  if (!value) return '—'
  const d = new Date(value)
  return isNaN(d) ? value : d.toLocaleString()
}

// Convert a display name to snake_case (e.g. "The Whisperer" -> "the_whisperer",
// "Tzkal-Zuk" -> "tzkal_zuk").
export function toSnakeCase(name) {
  return (name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
}

// Build a snake_case boss-name -> EHB rate map from bossehb entries.
export function buildEhbRateMap(ehbList) {
  const map = {}
  for (const e of ehbList || []) {
    const key = toSnakeCase(e.boss)
    if (key) map[key] = Number(e.ehb) || 0
    // Also by the name of the boss, whatever the spelling. The first one counts.
    const boss = '=' + bossKey(e.boss)
    if (boss !== '=' && map[boss] == null) map[boss] = Number(e.ehb) || 0
  }
  return map
}

// Resolve the EHB rate (efficient kills per hour) for a KC column (WOM metric).
// Prefers a direct snake_case match against bossehb boss names (the KC columns
// are the real WOM metrics, e.g. "the_whisperer"), then falls back to the
// WOM->boss mapping (whose boss_name is a board tile name like "Whisp + levi").
export function resolveEhbRate(column, mapping, ehbList, rateMap) {
  const rates = rateMap || buildEhbRateMap(ehbList)
  const key = toSnakeCase(column)
  if (rates[key] != null) return rates[key]
  const m = (mapping || []).find(
    (x) => normName(x.wom_metric) === normName(column),
  )
  if (m) {
    const bk = toSnakeCase(m.boss_name)
    if (rates[bk] != null) return rates[bk]
  }
  // Then every other name of the boss, and last the rate of a group it is in
  for (const boss of [bossKey(column), m && bossKey(m.boss_name), ...groupsOf(column)]) {
    if (boss && rates['=' + boss] != null) return rates['=' + boss]
  }
  return 0
}

// What isn't linked for a bingo, so nothing is left out without anyone noticing.
//   kills: bosses that were killed but have no EHB rate (they count as 0 hours)
//   missing: before there are kills, every boss without a rate
//   rates: rates that no WiseOldMan boss uses, usually a spelling mistake
//   tiles: tiles without a boss (their hours can't be shown)
export function findUnlinked({ kc, board, mapping, ehbList }) {
  const metrics = [...new Set([...mapping.map((m) => m.wom_metric), ...Object.keys(kc[0] || {}).filter((k) => k !== 'RSN')])]
  const rateMap = buildEhbRateMap(ehbList)
  const noRate = metrics
    .filter((m) => !(resolveEhbRate(m, mapping, ehbList, rateMap) > 0))
    .map((m) => ({ name: m, kills: kc.reduce((sum, row) => sum + (Number(row[m]) || 0), 0) }))
  const used = new Set(
    metrics.flatMap((m) => {
      const own = mapping.find((x) => normName(x.wom_metric) === normName(m))?.boss_name
      return [m, own].filter(Boolean).map(bossKey).concat(groupsOf(m))
    }),
  )
  const hasKills = kc.some((row) => metrics.some((m) => Number(row[m]) > 0))
  return {
    kills: noRate.filter((x) => x.kills > 0).sort((a, b) => b.kills - a.kills),
    missing: hasKills || !ehbList.length ? [] : noRate.map((x) => x.name),
    rates: [...new Set(ehbList.map((e) => e.boss).filter((b) => !used.has(bossKey(b))))],
    tiles: [...new Set(board.map((t) => t.text).filter((n) => n && !tileMetrics(n, mapping, metrics).length))],
  }
}

// Total EHB for a KC row = sum over boss columns of (KC / ehbRate).
export function computeEhb(kcRow, bossColumns, mapping, ehbList) {
  const rateMap = buildEhbRateMap(ehbList)
  let total = 0
  for (const col of bossColumns) {
    const rate = resolveEhbRate(col, mapping, ehbList, rateMap)
    const kc = Number(kcRow[col]) || 0
    if (rate > 0 && kc > 0) total += kc / rate
  }
  return total
}

// Compute a team's per-tile progress + total tile points + tiles done.
// Mirrors the original bundle's aggregation: for each tile, match drops by their
// notes against the tile's item names, compute a raw progress (drop count for
// Unique, summed item points for Points), then ratio = min(1, raw / req).
export function computeTeamTileProgress(teamDrops, tileItems, board, itemPointsMap) {
  const progress = {}
  board.forEach((t) => {
    const id = t.tile_id ?? t.id
    progress[id] = { ratio: 0, count: 0, raw: 0, points: 0, drops: [] }
  })

  let tilesDone = 0
  let completedPoints = 0
  let partialPoints = 0

  for (const t of board) {
    const id = t.tile_id ?? t.id
    const p = progress[id]

    // Drops whose notes match one of this tile's item names. On Levels boards
    // a drop only counts for the tiles in its `_allowed` set (lib/levels.js).
    const dropNames = (tileItems || [])
      .filter((ti) => ti.tileId === id)
      .map((ti) => normDrop(ti.dropName))
    let matching = (teamDrops || []).filter(
      (d) =>
        dropNames.includes(normDrop(d.notes)) &&
        (!d._allowed || d._allowed.has(id)),
    )
    // A Set tile takes every item once
    if (t.tileType === 'Set') {
      const had = new Set()
      const first = [...matching]
        .sort((a, b) => new Date(a.reviewedDate) - new Date(b.reviewedDate) || a.Id - b.Id)
        .filter((d) => !had.has(normDrop(d.notes)) && had.add(normDrop(d.notes)))
      matching = matching.filter((d) => first.includes(d))
    }
    p.count = matching.length
    p.drops = matching

    // Raw progress: drop count for Unique, summed item points for Points
    // (KC tiles stay at 0 — they complete via boss KC, not drops).
    let raw = 0
    if (t.tileType === 'Unique' || t.tileType === 'Set') {
      raw = matching.length
    } else if (t.tileType === 'Points') {
      raw = matching.reduce(
        (s, d) => s + (itemPointsMap[normDrop(d.notes)] || 0),
        0,
      )
    }
    p.raw = raw

    const req = Number(t.dropOrPointReq) || 1
    const ratio = Math.min(1, raw / req)
    p.ratio = ratio
    p.points = Math.round(ratio * (Number(t.points) || 0))

    if (ratio >= 1) {
      tilesDone += 1
      completedPoints += Number(t.points) || 0
    } else if (ratio > 0) {
      partialPoints += p.points
    }
  }

  const totalTilePoints = completedPoints + partialPoints

  return {
    progress,
    totalTilePoints,
    tilesDone,
    completedPoints,
    partialPoints,
  }
}

// Normal boards: completed rows + columns of the 5x5 grid and the bonus they
// earn. Tiles are taken in board order, as the original site did; a missing
// tile leaves its row and column incomplete.
export function computeLineBonus(board, progress, bonusPoints, size = 5) {
  const done = (i) => {
    const t = (board || [])[i]
    const p = t ? progress[t.tile_id ?? t.id] : null
    return !!p && p.ratio >= 1
  }
  const range = Array.from({ length: size }, (_, i) => i)
  let lines = 0
  for (const r of range) if (range.every((c) => done(r * size + c))) lines += 1
  for (const c of range) if (range.every((r) => done(r * size + c))) lines += 1
  const perLine = Number(bonusPoints) || 0
  return { lines, perLine, bonus: perLine > 0 ? lines * perLine : 0 }
}

// Tile completion status for a team: 'done' | 'started' | 'none'.
export function tileStatus(tile, progress) {
  const p = progress[tile.tile_id ?? tile.id]
  if (!p) return 'none'
  if (p.ratio >= 1) return 'done'
  if (p.count > 0 || p.raw > 0) return 'started'
  return 'none'
}
