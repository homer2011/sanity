// Levels bingo: board layout, per-team level progress and the global reveal.
//
// A Levels board is grid_rows x grid_cols and every row is a level. Only
// Level 1 is shown when the bingo starts. The next level is revealed to
// everyone as soon as ANY team completes the level before it. A team only
// scores on a level after completing every level before it: a drop approved
// before the team unlocked a tile's level does not count for that tile, unless
// an admin approved the drop as an exception in the Builder (Drop Bingo tab).
// An approved drop counts as soon as the team has unlocked its level.
//
// The same boss can be on several levels. A drop then goes to the tile that still
// needs it, or else to the newest one, never to both. flaskApp.py counts the same
// way (_score_bingo), so change the rules in both places. The server leaves out what
// is on the levels nobody has reached (tile.hidden).
//
// Normal boards (5x5, everything visible) are untouched by this module:
// computeLevelState() returns null and gateDrops() returns the drops as-is.

import { useMemo } from 'react'
import { getBoardSettings, getLevelOverrides } from '../api.js'
import { buildNameToTeam, normDrop, normName } from './bingo.js'

export const MAX_LEVELS = 20
export const MAX_TILES_PER_LEVEL = 10

export const NORMAL_SETTINGS = Object.freeze({
  type: 'normal',
  isLevels: false,
  rows: 5,
  cols: 5,
  bonusPoints: 0,
})

// What pages hold before the board settings have loaded.
export const EMPTY_META = Object.freeze({
  settings: NORMAL_SETTINGS,
  overrides: new Set(),
})

function clampInt(value, min, max, fallback) {
  const n = parseInt(value, 10)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, n))
}

// API board_settings -> { type, isLevels, rows, cols, bonusPoints }.
// A backend without the Levels columns reads as a Normal board.
export function normalizeBoardSettings(raw) {
  const isLevels = raw?.board_type === 'levels'
  return {
    type: isLevels ? 'levels' : 'normal',
    isLevels,
    rows: isLevels ? clampInt(raw?.grid_rows, 1, MAX_LEVELS, 5) : 5,
    cols: isLevels ? clampInt(raw?.grid_cols, 1, MAX_TILES_PER_LEVEL, 5) : 5,
    bonusPoints: Number(raw?.bonus_points) || 0,
  }
}

// Board settings + approved level exceptions for an event. Never throws, so a
// page still works (as a Normal board) when the backend is older.
export async function loadBoardMeta(eventId) {
  if (!eventId) return EMPTY_META
  const raw = await getBoardSettings(eventId).catch(() => null)
  const settings = normalizeBoardSettings(raw)
  if (!settings.isLevels) return { settings, overrides: new Set() }
  const list = await getLevelOverrides(eventId).catch(() => [])
  return {
    settings,
    overrides: new Set(
      (Array.isArray(list) ? list : []).map((o) => Number(o.submission_id)),
    ),
  }
}

const idOf = (t) => t.tile_id ?? t.id

// Grid slot (0-based) of a tile on a Levels board: its saved position, or its
// place in the list when the API sends no positions.
export function tileSlot(tile, index) {
  const p = Number(tile?.position)
  return Number.isFinite(p) && p >= 1 ? p - 1 : index
}

// Level (0-based row) of a tile on a Levels board.
export function tileLevel(tile, index, settings) {
  return Math.floor(tileSlot(tile, index) / settings.cols)
}

// The Levels board as rows (levels) of slots; an empty slot is null.
export function levelRows(board, settings) {
  const { rows, cols } = settings
  const slots = Array(rows * cols).fill(null)
  ;(board || []).forEach((t, i) => {
    const s = tileSlot(t, i)
    if (s >= 0 && s < slots.length && !slots[s]) slots[s] = t
  })
  return Array.from({ length: rows }, (_, r) => slots.slice(r * cols, (r + 1) * cols))
}

// Short tile label: "L2-3" (Level 2, tile 3) on Levels boards, "7" on Normal.
export function tileLabel(tile, index, settings) {
  if (!settings?.isLevels) return String(index + 1)
  const s = tileSlot(tile, index)
  return `L${Math.floor(s / settings.cols) + 1}-${(s % settings.cols) + 1}`
}

// When a drop counts from: its approval time (submissions store no other
// timestamp). Drops without one sort last.
export function dropTime(d) {
  const t = d?.reviewedDate ? new Date(d.reviewedDate).getTime() : NaN
  return Number.isFinite(t) ? t : Infinity
}

// Replays each team's drops in approval order to find which levels it has
// completed (and when), which tiles every drop counts for, and how many levels
// are revealed. Returns null for Normal boards.
//
//   teams[teamId]  = { completed, completedAt[level], finished }
//   dropInfo[Id]   = { teamId, counted, notCounted, waiting, already, approved }
//     counted    - tile ids the drop counts for
//     notCounted - tiles it matched on a level the team hadn't unlocked yet,
//                  when it didn't count for any other tile either
//     waiting    - approved exception, waiting for the team to unlock the level
//     already    - Set tiles that had this item already
//   revealed       = number of levels shown to everyone (0 before the start)
export function computeLevelState({
  settings,
  board,
  drops,
  nameToTeam,
  tileItems,
  itemPointsMap,
  overrides,
}) {
  if (!settings?.isLevels) return null
  const { rows, cols } = settings

  const levelOf = {}
  const tileById = {}
  const tilesByLevel = Array.from({ length: rows }, () => [])
  ;(board || []).forEach((t, i) => {
    const level = Math.floor(tileSlot(t, i) / cols)
    if (level < 0 || level >= rows) return
    levelOf[idOf(t)] = level
    tileById[idOf(t)] = t
    tilesByLevel[level].push(t)
  })

  // Normalized item name -> ids of the tiles that list it.
  const tilesByItem = {}
  ;(tileItems || []).forEach((ti) => {
    if (levelOf[ti.tileId] == null) return
    const key = normDrop(ti.dropName)
    if (!tilesByItem[key]) tilesByItem[key] = []
    if (!tilesByItem[key].includes(ti.tileId)) tilesByItem[key].push(ti.tileId)
  })

  // Same progress rules as computeTeamTileProgress: a Unique tile counts drops,
  // a Set tile different items, a Points tile sums item points, KC tiles get
  // nothing from drops.
  const gain = (tile, d) =>
    tile.tileType === 'Unique' || tile.tileType === 'Set'
      ? 1
      : tile.tileType === 'Points'
        ? (itemPointsMap || {})[normDrop(d.notes)] || 0
        : 0
  const required = (tile) => Number(tile.dropOrPointReq) || 1

  const byTeam = new Map()
  ;(drops || []).forEach((d) => {
    const teamId = (nameToTeam || {})[normName(d.submitter)] ?? null
    if (!byTeam.has(teamId)) byTeam.set(teamId, [])
    byTeam.get(teamId).push(d)
  })

  const teams = {}
  const dropInfo = {}

  for (const [teamId, list] of byTeam) {
    // Drops from players without a team never unlock anything.
    const canAdvance = teamId != null
    const raw = {}
    const had = new Set() // items the Set tiles have
    const completedAt = []
    const pending = [] // approved exceptions waiting for their level
    let completed = 0

    const isDone = (id) => (raw[id] || 0) >= required(tileById[id])
    const apply = (ids, d, info) => {
      const item = normDrop(d.notes)
      const free = ids.filter((id) => {
        info.waiting.delete(id)
        const again = tileById[id].tileType === 'Set' && had.has(`${id} ${item}`)
        if (again) info.already.add(id)
        return !again
      })
      const open = free.filter((id) => !isDone(id))
      const newest = Math.max(...free.map((id) => levelOf[id]))
      ;(open.length ? open : free.filter((id) => levelOf[id] === newest)).forEach((id) => {
        raw[id] = (raw[id] || 0) + gain(tileById[id], d)
        had.add(`${id} ${item}`)
        info.counted.add(id)
      })
    }
    const levelDone = (level) =>
      tilesByLevel[level].every((t) => isDone(idOf(t)))
    // Complete every level that is now done, unlocking the next one. Approved
    // exceptions for a newly unlocked level count right away, which can
    // complete that level too.
    const advance = (time) => {
      while (canAdvance && completed < rows && levelDone(completed)) {
        completedAt[completed] = time
        completed += 1
        if (completed < rows) {
          pending.forEach((p) =>
            apply(p.ids.filter((id) => levelOf[id] === completed), p.drop, p.info),
          )
        }
      }
    }

    advance(null) // levels with no tiles at all count as done
    const ordered = [...list].sort(
      (a, b) => dropTime(a) - dropTime(b) || Number(a.Id) - Number(b.Id),
    )
    ordered.forEach((d) => {
      const time = dropTime(d)
      const info = {
        teamId,
        counted: new Set(),
        notCounted: new Set(),
        waiting: new Set(),
        already: new Set(),
        approved: !!overrides?.has(Number(d.Id)),
      }
      const matched = tilesByItem[normDrop(d.notes)] || []
      apply(matched.filter((id) => levelOf[id] <= completed), d, info)
      const locked = matched.filter((id) => levelOf[id] > completed)
      if (locked.length) {
        if (info.approved && canAdvance) {
          locked.forEach((id) => info.waiting.add(id))
          pending.push({ drop: d, ids: locked, info })
        } else if (!info.counted.size) {
          locked.forEach((id) => info.notCounted.add(id))
        }
      }
      dropInfo[d.Id] = info
      advance(Number.isFinite(time) ? time : null)
    })

    if (canAdvance) {
      teams[teamId] = { completed, completedAt, finished: completed >= rows }
    }
  }

  const best = Math.max(0, ...Object.values(teams).map((t) => t.completed))
  // The server can be half a minute behind, and shows nothing before the start
  const secret = tilesByLevel.findIndex((tiles) => tiles.some((t) => t.hidden))
  return {
    rows,
    cols,
    levelOf,
    tilesByLevel,
    teams,
    dropInfo,
    revealed: Math.min(secret === -1 ? rows : secret, best + 1),
  }
}

// How many levels a team has completed (0 if it has no drops yet).
export function teamCompleted(state, teamId) {
  return state?.teams?.[teamId]?.completed ?? 0
}

// Where a level stands for one team:
//   'done'    - the team completed it
//   'current' - the level the team is working on
//   'locked'  - revealed by another team, but this team hasn't finished the
//               level before it yet
//   'hidden'  - no team has reached it yet
export function levelStatus(state, teamId, level) {
  if (level >= state.revealed) return 'hidden'
  const completed = teamCompleted(state, teamId)
  if (level < completed) return 'done'
  if (level === completed) return 'current'
  return 'locked'
}

// Drops annotated with `_allowed` (the tile ids each drop counts for), which
// computeTeamTileProgress / computeDropTiles honour. Normal boards: unchanged.
export function gateDrops(drops, state) {
  if (!state) return drops
  return (drops || []).map((d) => ({
    ...d,
    _allowed: state.dropInfo[d.Id]?.counted ?? new Set(),
  }))
}

// One-stop hook for pages: level state + gated drops + the name -> team map.
export function useLevelGate({ meta, board, drops, members, tileItems, itemPointsMap }) {
  const nameToTeam = useMemo(() => buildNameToTeam(members), [members])
  const state = useMemo(
    () =>
      computeLevelState({
        settings: meta.settings,
        overrides: meta.overrides,
        board,
        drops,
        nameToTeam,
        tileItems,
        itemPointsMap,
      }),
    [meta, board, drops, nameToTeam, tileItems, itemPointsMap],
  )
  const gatedDrops = useMemo(() => gateDrops(drops, state), [drops, state])
  return { state, drops: gatedDrops, nameToTeam }
}

// "13 Dec 21:04" style time for level completions.
export function formatShortTime(ms) {
  if (ms == null || !Number.isFinite(ms)) return null
  return new Date(ms).toLocaleString([], {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}
