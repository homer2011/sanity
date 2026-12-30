import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useEvent } from '../context/EventContext.jsx'
import {
  getTeams,
  getTeamMembers,
  getRsnKc,
  getBossEhb,
  getBossMapping,
  getDrops,
  getBoard,
  getTileItems,
  getBossItems,
} from '../api.js'
import { Loading, ErrorBox } from '../components/Status.jsx'
import { CardHead, Icon } from '../components/Icons.jsx'
import TileModal from '../components/TileModal.jsx'
import {
  buildItemPointsMap,
  computeDropTiles,
  computeEhb,
  computeLineBonus,
  computeTeamTileProgress,
  normName,
  tileStatus,
} from '../lib/bingo.js'
import {
  EMPTY_META,
  dropTime,
  levelRows,
  levelStatus,
  loadBoardMeta,
  teamCompleted,
  tileLabel,
  useLevelGate,
} from '../lib/levels.js'

// Team line colours, from the main site's palette.
const CHART_COLORS = [
  '#22d3ee',
  '#fb7185',
  '#34d399',
  '#fbbf24',
  '#818cf8',
  '#c084fc',
  '#fb923c',
  '#38bdf8',
]

// One small tile in a team's progress card, in the same style as the team
// page's tiles. `locked`: on a level this team can't score on yet.
// Hovering shows a TileHoverCard with the tile's details and progress.
function MiniCell({ tile, status, locked = false, onTip, onOpen }) {
  const look = locked ? 'is-locked' : status === 'done' ? 'is-done' : status === 'started' ? 'is-started' : ''
  return (
    <button
      type="button"
      aria-label={`${tile.text}: details`}
      onClick={() => {
        onTip?.(null)
        onOpen?.()
      }}
      className={`sn-tile sn-mini ${look} relative block w-full aspect-square cursor-pointer overflow-hidden rounded-md border transition-transform duration-150 hover:z-10 hover:scale-[1.08] hover:border-sn-cyan/70`}
      onMouseEnter={(e) => onTip?.(e.currentTarget.getBoundingClientRect())}
      onMouseLeave={() => onTip?.(null)}
    >
      {tile.image_url ? (
        <img
          src={tile.image_url}
          alt={tile.text}
          className="w-full h-full object-contain p-[2px]"
          style={{
            filter: locked
              ? 'brightness(0.2) grayscale(100%)'
              : status === 'done'
                ? 'none'
                : status === 'started'
                  ? 'brightness(0.8)'
                  : 'brightness(0.35) grayscale(100%)',
          }}
        />
      ) : (
        <span
          className={`flex h-full items-center justify-center p-[2px] text-center sn-mini-text font-medium leading-[1.15] ${
            locked ? 'text-slate-600' : status === 'none' ? 'text-slate-400' : 'text-slate-100'
          }`}
        >
          <span className="line-clamp-4">{tile.text}</span>
        </span>
      )}
    </button>
  )
}

const TIP_STATUS = {
  done: ['Completed', 'sn-chip-cyan'],
  started: ['In progress', 'sn-chip-gold'],
  none: ['Not started', 'sn-chip-muted'],
  locked: ['Level locked', 'sn-chip-muted'],
}

// Floating card with a tile's details and one team's progress on it.
function TileHoverCard({ tip }) {
  const { tile, status, locked, label, team, p, rect } = tip
  const W = 280
  const left = Math.max(8, Math.min(window.innerWidth - W - 8, rect.left + rect.width / 2 - W / 2))
  const above = rect.top > 300
  const style = above
    ? { left, width: W, bottom: window.innerHeight - rect.top + 10 }
    : { left, width: W, top: rect.bottom + 10 }
  const req = Number(tile.dropOrPointReq) || 1
  const raw = p?.raw ?? 0
  const pct = Math.min(100, (raw / req) * 100)
  const [statusText, chip] = TIP_STATUS[locked ? 'locked' : status] || TIP_STATUS.none
  return (
    <div role="tooltip" className="sn-card sn-modal pointer-events-none fixed z-[60] p-4" style={style}>
      <div className="flex gap-3">
        {tile.image_url ? (
          <img
            src={tile.image_url}
            alt=""
            className="h-14 w-14 flex-none rounded-lg bg-black/30 object-contain p-1 ring-1 ring-sn-line-strong"
          />
        ) : null}
        <div className="min-w-0">
          <div className="sn-label">{label ? `Tile ${label}` : 'Tile'}</div>
          <div className="mt-0.5 font-display text-base font-semibold leading-tight text-slate-50">
            {tile.text}
          </div>
          {tile.sub_text ? (
            <p className="mt-1 line-clamp-3 text-xs leading-snug text-slate-400">{tile.sub_text}</p>
          ) : null}
        </div>
      </div>

      <div className="sn-subcard mt-3 grid grid-cols-3 gap-2 px-3 py-2 text-center">
        <div>
          <div className="sn-label">Type</div>
          <div className="truncate text-sm font-semibold text-slate-100">{tile.tileType || '—'}</div>
        </div>
        <div>
          <div className="sn-label">Needed</div>
          <div className="font-mono text-sm font-semibold text-slate-100">{tile.dropOrPointReq ?? '—'}</div>
        </div>
        <div>
          <div className="sn-label">Points</div>
          <div className="font-mono text-sm font-semibold text-amber-400">{tile.points}</div>
        </div>
      </div>

      <div className="mt-3">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className="truncate text-xs text-slate-300">{team}</span>
          <span className="font-mono text-xs text-slate-200">
            {raw} / {req}
          </span>
        </div>
        <div className="sn-progress h-1.5">
          <div className="sn-progress-fill" style={{ width: `${locked ? 0 : pct}%` }} />
        </div>
        <div className="mt-2.5 flex justify-end">
          <span className={`sn-chip ${chip}`}>{statusText}</span>
        </div>
      </div>
    </div>
  )
}

// A team's Levels board in miniature: hidden levels are thin bars.
function LevelsMiniBoard({ board, settings, state, teamId, progress, showTip, openTile }) {
  return (
    <div className="space-y-1 mt-1">
      {levelRows(board, settings).map((row, level) => {
        const status = levelStatus(state, teamId, level)
        if (status === 'hidden') {
          return (
            <div
              key={level}
              className="h-1.5 rounded-sm bg-slate-400/10"
              title={`Level ${level + 1}: not revealed yet`}
            />
          )
        }
        return (
          <div
            key={level}
            className="grid gap-1"
            style={{ gridTemplateColumns: `repeat(${settings.cols}, minmax(0, 1fr))` }}
          >
            {row.map((tile, c) =>
              tile ? (
                <MiniCell
                  key={tile.tile_id ?? `${level}-${c}`}
                  tile={tile}
                  status={tileStatus(tile, progress)}
                  locked={status === 'locked'}
                  onTip={(rect) => showTip(tile, status === 'locked', rect)}
                  onOpen={() => openTile(tile)}
                />
              ) : (
                <div
                  key={`empty-${level}-${c}`}
                  className="aspect-square rounded-md border border-dashed border-sn-line"
                />
              ),
            )}
          </div>
        )
      })}
    </div>
  )
}

export default function Overview() {
  const { selectedEventId, selectedEvent } = useEvent()
  const [teams, setTeams] = useState([])
  const [members, setMembers] = useState([])
  const [kc, setKc] = useState([])
  const [ehb, setEhb] = useState([])
  const [mapping, setMapping] = useState([])
  const [drops, setDrops] = useState([])
  const [board, setBoard] = useState([])
  const [tileItems, setTileItems] = useState([])
  const [bossItems, setBossItems] = useState([])
  const [meta, setMeta] = useState(EMPTY_META)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  // Refresh button: reloads everything while the current numbers stay up.
  const [reloadKey, setReloadKey] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const [refreshError, setRefreshError] = useState(null)
  const [lastUpdated, setLastUpdated] = useState(null)
  const shownEventRef = useRef(undefined) // event whose data is on screen

  // Tile hover card in Team Progress; hidden again on scroll or resize.
  const [tip, setTip] = useState(null)
  // Tile pop-up opened from Team Progress: { tile, teamId }.
  const [openTile, setOpenTile] = useState(null)
  const closeTile = useCallback(() => setOpenTile(null), [])
  useEffect(() => {
    if (!tip) return undefined
    const hide = () => setTip(null)
    window.addEventListener('scroll', hide, true)
    window.addEventListener('resize', hide)
    return () => {
      window.removeEventListener('scroll', hide, true)
      window.removeEventListener('resize', hide)
    }
  }, [tip])

  useEffect(() => {
    let active = true
    const isRefresh = shownEventRef.current === selectedEventId
    if (isRefresh) setRefreshing(true)
    else setLoading(true)
    setError(null)
    setRefreshError(null)
    Promise.all([
      getTeams(selectedEventId),
      getTeamMembers(selectedEventId),
      getRsnKc(selectedEventId),
      getBossEhb(selectedEventId),
      getBossMapping(),
      getDrops(selectedEventId),
      getBoard(selectedEventId),
      getTileItems(selectedEventId),
      getBossItems(selectedEventId),
      loadBoardMeta(selectedEventId),
    ])
      .then(([t, m, k, e, map, d, b, ti, bi, bm]) => {
        if (!active) return
        setTeams(t)
        setMembers(m)
        setKc(k)
        setEhb(e)
        setMapping(map)
        setDrops(d)
        setBoard(b)
        setTileItems(ti)
        setBossItems(bi)
        setMeta(bm)
        shownEventRef.current = selectedEventId
        setLastUpdated(new Date())
      })
      .catch((err) => {
        if (!active) return
        const message = err.message || String(err)
        if (isRefresh) setRefreshError(message)
        else setError(message)
      })
      .finally(() => {
        if (!active) return
        setLoading(false)
        setRefreshing(false)
      })
    return () => {
      active = false
    }
  }, [selectedEventId, reloadKey])

  const itemPointsMap = useMemo(() => buildItemPointsMap(bossItems), [bossItems])

  // Levels boards: which tiles each drop counts for (Normal: drops unchanged).
  // nameToTeam maps displayName and every RSN variant to a team id.
  const {
    state: levelState,
    drops: gatedDrops,
    nameToTeam,
  } = useLevelGate({ meta, board, drops, members, tileItems, itemPointsMap })
  const settings = meta.settings

  // Tile labels as shown on the Board page ("7", or "L2-3" on Levels boards).
  const tileLabels = useMemo(() => {
    const map = {}
    board.forEach((t, i) => (map[t.tile_id ?? t.id] = tileLabel(t, i, settings)))
    return map
  }, [board, settings])

  const bossColumns = useMemo(() => {
    const row = kc[0]
    return row ? Object.keys(row).filter((k) => k !== 'RSN') : []
  }, [kc])

  const totalBoardPoints = useMemo(
    () => board.reduce((s, t) => s + (Number(t.points) || 0), 0),
    [board],
  )

  // A drop belongs to the team of its SUBMITTER (matching the original bundle).
  const teamDrops = useMemo(() => {
    const map = {}
    teams.forEach((t) => (map[t.id] = []))
    gatedDrops.forEach((d) => {
      const tid = nameToTeam[normName(d.submitter)]
      if (tid && map[tid]) map[tid].push(d)
    })
    return map
  }, [teams, gatedDrops, nameToTeam])

  const teamStats = useMemo(() => {
    return teams.map((t) => {
      const {
        tilesDone,
        progress,
        completedPoints,
        partialPoints,
      } = computeTeamTileProgress(
        teamDrops[t.id] || [],
        tileItems,
        board,
        itemPointsMap,
      )
      // Normal boards: bonus per completed row/column. Levels: no bonus.
      const lineBonus = settings.isLevels
        ? { lines: 0, bonus: 0 }
        : computeLineBonus(board, progress, settings.bonusPoints)
      const roster = members.filter((m) => m.team_id === t.id)
      let teamEhb = 0
      roster.forEach((m) => {
        const names = [m.rsn, m.mainRSN, m.altRSN, m.alt2RSN, m.displayName]
        const row = kc.find((r) =>
          names.some((n) => n && normName(n) === normName(r.RSN)),
        )
        if (row) teamEhb += computeEhb(row, bossColumns, mapping, ehb)
      })
      return {
        team_id: t.id,
        team_name: t.name,
        image_url: t.image_url,
        captain: t.captain_name,
        co_captain: t.cocaptain_name,
        tiles_done: tilesDone,
        team_ehb: teamEhb,
        team_points: completedPoints + lineBonus.bonus,
        line_bonus: lineBonus.bonus,
        lines: lineBonus.lines,
        partial_points: partialPoints,
        levels_done: levelState ? teamCompleted(levelState, t.id) : 0,
        progress,
        completion_percentage:
          totalBoardPoints > 0 ? (completedPoints / totalBoardPoints) * 100 : 0,
      }
    })
  }, [teams, members, kc, bossColumns, mapping, ehb, teamDrops, tileItems, board, itemPointsMap, totalBoardPoints, settings, levelState])

  // Per-player EHB.
  const playerEhb = useMemo(() => {
    const map = {}
    kc.forEach((row) => {
      map[normName(row.RSN)] = computeEhb(row, bossColumns, mapping, ehb)
    })
    return map
  }, [kc, bossColumns, mapping, ehb])

  // Per-player tile points (split tile contribution across credited members).
  const playerPoints = useMemo(() => {
    const map = {}
    for (const d of gatedDrops) {
      const names = (d.member_names || '')
        .split(',')
        .map((s) => normName(s.trim()))
        .filter(Boolean)
      const { tilePoints } = computeDropTiles(
        d.notes,
        tileItems,
        board,
        itemPointsMap,
        d._allowed,
      )
      if (names.length) {
        const share = tilePoints / names.length
        names.forEach((n) => (map[n] = (map[n] || 0) + share))
      } else if (d.submitter) {
        map[normName(d.submitter)] = (map[normName(d.submitter)] || 0) + tilePoints
      }
    }
    return map
  }, [gatedDrops, tileItems, board, itemPointsMap])

  const topEhb = useMemo(
    () =>
      Object.entries(playerEhb)
        .map(([name, val]) => ({ name, val }))
        .filter((p) => p.val > 0)
        .sort((a, b) => b.val - a.val)
        .slice(0, 5),
    [playerEhb],
  )

  const topPoints = useMemo(
    () =>
      Object.entries(playerPoints)
        .map(([name, val]) => ({ name, val }))
        .sort((a, b) => b.val - a.val)
        .slice(0, 5),
    [playerPoints],
  )

  // Cumulative tile-points series per team (for the Points Over Time chart).
  const series = useMemo(() => {
    const start = selectedEvent
      ? new Date(selectedEvent.start_date).getTime()
      : null
    return teams
      .map((t, i) => {
        const ds = (teamDrops[t.id] || [])
          .slice()
          .sort((a, b) => new Date(a.reviewedDate) - new Date(b.reviewedDate))
        let cum = 0
        const pts = [{ t: start, v: 0 }]
        for (const d of ds) {
          const ts = new Date(d.reviewedDate).getTime()
          if (Number.isNaN(ts)) continue
          const { tilePoints } = computeDropTiles(
            d.notes,
            tileItems,
            board,
            itemPointsMap,
            d._allowed,
          )
          cum += tilePoints
          pts.push({ t: ts, v: cum })
        }
        return { name: t.name, color: CHART_COLORS[i % CHART_COLORS.length], pts }
      })
      .filter((s) => s.pts.length > 1)
  }, [teams, teamDrops, tileItems, board, itemPointsMap, selectedEvent])

  // Most recently approved drop, shown next to the Refresh button.
  const latestDrop = useMemo(() => {
    let best = null
    for (const d of drops) {
      const t = dropTime(d)
      if (Number.isFinite(t) && (!best || t > dropTime(best))) best = d
    }
    return best
  }, [drops])

  if (loading) return <Loading />
  if (error) return <ErrorBox message={error} />

  const start = selectedEvent ? new Date(selectedEvent.start_date) : null
  const end = selectedEvent ? new Date(selectedEvent.end_date) : null
  const now = new Date()
  const remainingMs = end && end > now ? end - now : null
  const hoursRemaining = remainingMs != null ? remainingMs / 36e5 : null
  const fmtDuration = (ms) =>
    `${Math.floor(ms / 36e5)}h ${Math.floor((ms % 36e5) / 6e4)}m`
  const datesValid =
    start && end && !Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime())
  const phase = !datesValid ? null : now < start ? 'upcoming' : now > end ? 'ended' : 'live'

  const fmtDateTime = (d) => {
    const pad = (n) => String(n).padStart(2, '0')
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`
  }

  const leaderboard = [...teamStats].sort(
    (a, b) =>
      b.tiles_done - a.tiles_done ||
      b.team_points - a.team_points ||
      b.team_ehb - a.team_ehb,
  )

  const levelLabel = (t) =>
    t.levels_done >= levelState.rows
      ? `✓ ${levelState.rows}/${levelState.rows}`
      : `${t.levels_done + 1} / ${levelState.rows}`

  const latestTeamId = latestDrop ? nameToTeam[normName(latestDrop.submitter)] : null
  const latestTeam = latestTeamId ? teams.find((t) => t.id === latestTeamId) : null

  // Hover handler for one team's mini board: shows or hides the tile card.
  const showTipFor = (t) => (tile, locked, rect) => {
    if (!rect) return setTip(null)
    const id = tile.tile_id ?? tile.id
    setTip({
      tile,
      locked,
      status: tileStatus(tile, t.progress),
      label: tileLabels[id],
      team: t.team_name,
      p: t.progress[id],
      rect,
    })
  }

  const leader = leaderboard[0]
  const hasLeader = leader && (leader.tiles_done > 0 || leader.team_points > 0)

  return (
    <div className="space-y-6">
      {/* Hero: event, refresh and the key numbers */}
      <div className="sn-card sn-hero sn-reveal p-0 overflow-hidden">
        <div className="flex flex-col gap-5 p-6 sm:p-7 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <span className="sn-chip sn-chip-cyan">Sanity Bingo</span>
              {phase === 'live' && (
                <span className="sn-label sn-live text-emerald-300">
                  <span className="sn-live-dot" />
                  Live
                </span>
              )}
              {phase === 'upcoming' && <span className="sn-chip sn-chip-gold">Upcoming</span>}
              {phase === 'ended' && <span className="sn-chip sn-chip-muted">Ended</span>}
            </div>
            <h1 className="sn-page-title mt-4">{selectedEvent?.name || 'Sanity Bingo'}</h1>
            {datesValid && (
              <p className="mt-3 font-mono text-xs text-slate-400">
                {fmtDateTime(start)} → {fmtDateTime(end)}
              </p>
            )}
          </div>
          <div className="flex flex-col items-start gap-2 lg:items-end">
            <button
              type="button"
              onClick={() => setReloadKey((k) => k + 1)}
              disabled={refreshing}
              className="sn-btn"
            >
              <Icon name="refresh" className={refreshing ? 'animate-spin' : ''} />
              {refreshing ? 'Refreshing…' : 'Refresh'}
            </button>
            {lastUpdated && (
              <span className="sn-label">Updated {lastUpdated.toLocaleTimeString()}</span>
            )}
            {refreshError && (
              <span className="text-xs text-rose-300">Couldn&apos;t refresh: {refreshError}</span>
            )}
          </div>
        </div>

        <div className="sn-stats">
          <div className="sn-stat">
            <div className="sn-stat-top">
              <span className="sn-label">
                {phase === 'upcoming' ? 'Starts in' : phase === 'ended' ? 'Event' : 'Time left'}
              </span>
              <Icon name="clock" />
            </div>
            <div
              className={`sn-stat-value ${
                phase === 'live' && hoursRemaining < 24 ? 'text-rose-300' : ''
              }`}
            >
              {phase === 'upcoming'
                ? fmtDuration(start - now)
                : phase === 'live'
                  ? fmtDuration(remainingMs)
                  : phase === 'ended'
                    ? 'Ended'
                    : '—'}
            </div>
            <div className="sn-stat-sub">
              {phase === 'upcoming'
                ? `Starts ${fmtDateTime(start)}`
                : phase === 'live'
                  ? `Ends ${fmtDateTime(end)}`
                  : phase === 'ended'
                    ? `Ended ${fmtDateTime(end)}`
                    : '\u00a0'}
            </div>
          </div>

          <div className="sn-stat">
            <div className="sn-stat-top">
              <span className="sn-label">Leader</span>
              <Icon name="trophy" />
            </div>
            <div className="sn-stat-value" title={hasLeader ? leader.team_name : undefined}>
              {hasLeader ? leader.team_name : '—'}
            </div>
            <div className="sn-stat-sub">
              {hasLeader
                ? `${leader.tiles_done}/${board.length} tiles · ${Math.round(leader.team_points)} pts`
                : 'No tiles completed yet'}
            </div>
          </div>

          <div className="sn-stat">
            <div className="sn-stat-top">
              <span className="sn-label">Board</span>
              <Icon name="grid" />
            </div>
            <div className="sn-stat-value">{levelState ? 'Levels' : 'Normal'}</div>
            <div className="sn-stat-sub">
              {levelState
                ? `${levelState.revealed}/${levelState.rows} levels revealed · ${settings.cols} tiles each`
                : `${board.length} tiles${settings.bonusPoints > 0 ? ` · +${settings.bonusPoints} per line` : ''}`}
            </div>
          </div>

          <div className="sn-stat">
            <div className="sn-stat-top">
              <span className="sn-label">Latest drop</span>
              <Icon name="gem" />
            </div>
            <div className="sn-stat-value text-xl leading-[1.4]" title={latestDrop?.notes}>
              {latestDrop ? latestDrop.notes : '—'}
            </div>
            <div className="sn-stat-sub">
              {latestDrop ? (
                <>
                  {latestDrop.submitter && <>by {latestDrop.submitter} </>}
                  {latestTeam && <span className="text-sn-cyan">({latestTeam.name}) </span>}
                  ·{' '}
                  {new Date(latestDrop.reviewedDate).toLocaleString([], {
                    day: 'numeric',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </>
              ) : (
                'No drops yet'
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        <div className="xl:col-span-2 sn-card sn-reveal" style={{ '--d': 1 }}>
          <CardHead icon="trophy" tone="gold" title="Leaderboard">
            <span className="sn-label">
              {teams.length} {teams.length === 1 ? 'team' : 'teams'}
            </span>
          </CardHead>
          <div className="overflow-x-auto">
            <table className="sn-table w-full text-sm">
              <thead>
                <tr className="text-left">
                  <th className="pl-4 pr-1 py-3 w-8">#</th>
                  <th className="px-4 py-3">Team</th>
                  <th className="px-4 py-3">Captain</th>
                  <th className="px-4 py-3">Co-Captain</th>
                  {levelState && <th className="px-4 py-3 text-right">Level</th>}
                  <th className="px-4 py-3 text-right">Tiles</th>
                  <th className="px-4 py-3 text-right">EHB</th>
                  <th className="px-4 py-3 text-right">Points</th>
                  <th className="px-4 py-3">Progress</th>
                </tr>
              </thead>
              <tbody>
                {leaderboard.map((t, i) => (
                  <tr key={t.team_id}>
                    <td className={`sn-pos pl-4 pr-1 py-3 ${i < 3 ? `is-${i + 1}` : ''}`}>
                      {String(i + 1).padStart(2, '0')}
                    </td>
                    <td className="px-4 py-3">
                      <Link
                        to={`/teams/${t.team_id}`}
                        className="group flex items-center gap-2.5"
                      >
                        {t.image_url ? (
                          <img
                            src={t.image_url}
                            alt={t.team_name}
                            className="w-7 h-7 rounded-lg object-cover ring-1 ring-sn-line-strong"
                          />
                        ) : null}
                        <span className="font-medium text-slate-100 group-hover:text-sn-cyan transition-colors">
                          {t.team_name}
                        </span>
                      </Link>
                    </td>
                    <td className="px-4 py-3">{t.captain ?? '—'}</td>
                    <td className="px-4 py-3">{t.co_captain ?? '—'}</td>
                    {levelState && (
                      <td
                        className="px-4 py-3 text-right font-mono text-[13px] font-semibold text-sn-cyan whitespace-nowrap"
                        title={`${t.levels_done} of ${levelState.rows} levels completed`}
                      >
                        {levelLabel(t)}
                      </td>
                    )}
                    <td className="px-4 py-3 text-right font-mono text-[13px] whitespace-nowrap">
                      {t.tiles_done} / {board.length}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-[13px]">
                      {Math.round(t.team_ehb)}
                    </td>
                    <td
                      className="px-4 py-3 text-right font-mono text-[13px] font-semibold text-sn-ice whitespace-nowrap"
                      title={
                        t.line_bonus > 0
                          ? `Includes +${t.line_bonus} row/column bonus (${t.lines} ${t.lines === 1 ? 'line' : 'lines'})`
                          : undefined
                      }
                    >
                      {Math.round(t.team_points)}
                      {t.partial_points > 0 && (
                        <span className="text-xs text-slate-500 font-normal">
                          +{Math.round(t.partial_points)}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2 min-w-[120px]">
                        <div className="sn-progress h-1.5 flex-1">
                          <div
                            className="sn-progress-fill"
                            style={{ width: `${Math.min(100, t.completion_percentage)}%` }}
                          />
                        </div>
                        <span className="w-9 text-right font-mono text-[11px] text-slate-300">
                          {t.completion_percentage.toFixed(0)}%
                        </span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-6">
          <TopList
            title="Top 5 EHB"
            icon="swords"
            tone="indigo"
            unit="EHB"
            rows={topEhb}
            delay={2}
          />
          <TopList
            title="Top 5 Points"
            icon="star"
            tone="gold"
            unit="pts"
            rows={topPoints}
            delay={3}
          />
        </div>
      </div>

      <div className="sn-card sn-reveal" style={{ '--d': 4 }}>
        <CardHead icon="grid" title="Team Progress">
          <span className="sn-label hidden sm:inline">Click a tile for details</span>
        </CardHead>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {teamStats.map((t) => (
            <div key={t.team_id} className="sn-subcard p-3">
              <Link
                to={`/teams/${t.team_id}`}
                className="group mb-1.5 flex min-w-0 items-center gap-2"
                title={`Open ${t.team_name}'s board`}
              >
                {t.image_url ? (
                  <img
                    src={t.image_url}
                    alt={t.team_name}
                    className="w-6 h-6 rounded-md object-cover"
                  />
                ) : null}
                <h4 className="truncate font-display font-semibold text-slate-100 transition-colors group-hover:text-sn-cyan">
                  {t.team_name}
                </h4>
                <span className="flex-none text-sn-faint transition-all group-hover:translate-x-0.5 group-hover:text-sn-cyan">
                  →
                </span>
              </Link>
              <div className="mb-1 font-mono text-[10.5px] text-slate-500">
                <span className="text-slate-300">
                  {t.tiles_done}/{board.length}
                </span>{' '}
                tiles
                {levelState && (
                  <>
                    {' '}
                    · <span className="text-slate-300">Lvl {levelLabel(t)}</span>
                  </>
                )}{' '}
                · <span className="text-sn-ice">{Math.round(t.team_points)}</span> pts
              </div>
              {levelState ? (
                <LevelsMiniBoard
                  board={board}
                  settings={settings}
                  state={levelState}
                  teamId={t.team_id}
                  progress={t.progress}
                  showTip={showTipFor(t)}
                  openTile={(tile) => setOpenTile({ tile, teamId: t.team_id })}
                />
              ) : (
                <div className="grid grid-cols-5 gap-1 mt-1">
                  {board.map((tile, i) => (
                    <MiniCell
                      key={tile.tile_id ?? i}
                      tile={tile}
                      status={tileStatus(tile, t.progress)}
                      onTip={(rect) => showTipFor(t)(tile, false, rect)}
                      onOpen={() => setOpenTile({ tile, teamId: t.team_id })}
                    />
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      <PointsOverTimeChart series={series} start={start} end={end} />

      {tip && <TileHoverCard tip={tip} />}

      {openTile &&
        (() => {
          const t = teamStats.find((x) => x.team_id === openTile.teamId)
          if (!t) return null
          return (
            <TileModal
              tile={openTile.tile}
              teamName={t.team_name}
              teamId={t.team_id}
              progress={t.progress}
              teamDrops={teamDrops[t.team_id]}
              tileItems={tileItems}
              levelState={levelState}
              onClose={closeTile}
            />
          )
        })()}
    </div>
  )
}

// Ranked top-5 list, styled like the main site's ranked lists.
function TopList({ title, icon, tone, unit, rows, delay }) {
  return (
    <div className="sn-card sn-reveal" style={{ '--d': delay }}>
      <CardHead icon={icon} tone={tone} title={title} as="h3" className="mb-3" />
      {rows.length === 0 ? (
        <p className="px-2.5 py-2 text-sm text-sn-faint">No data for this bingo</p>
      ) : (
        <ol className="sn-list">
          {rows.map((p, i) => (
            <li key={p.name}>
              <Link to={`/player/${encodeURIComponent(p.name)}`} className="sn-row group">
                <span className={`sn-pos ${i < 3 ? `is-${i + 1}` : ''}`}>
                  {String(i + 1).padStart(2, '0')}
                </span>
                <span className="sn-row-name group-hover:text-sn-cyan transition-colors">
                  {p.name}
                </span>
                <span className="sn-row-value">
                  {Math.round(p.val)}
                  <small className="ml-1 text-[11px] text-sn-faint">{unit}</small>
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

function PointsOverTimeChart({ series, start, end }) {
  if (!series.length) return null

  // X domain: event start -> now (clamped to event end if the event is over).
  const nowMs = Date.now()
  const x0 = start
    ? start.getTime()
    : Math.min(...series.flatMap((s) => s.pts.map((p) => p.t)))
  const x1 = Math.min(nowMs, end ? end.getTime() : nowMs)
  if (x1 <= x0) return null

  const maxV = Math.max(1, ...series.flatMap((s) => s.pts.map((p) => p.v)))

  const W = 700
  const H = 300
  const padL = 50
  const padR = 20
  const padT = 20
  const padB = 30

  const sx = (t) => padL + ((t - x0) / (x1 - x0)) * (W - padL - padR)
  const sy = (v) => H - padB - (v / maxV) * (H - padT - padB)

  const spanHours = (x1 - x0) / 36e5
  // Under a day: times only. Under ~10 days: date and time, so ticks on the
  // same day don't repeat the same label. Longer: dates only.
  const fmtTime = (t) =>
    spanHours < 24
      ? new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : spanHours < 240
        ? new Date(t).toLocaleString([], {
            day: 'numeric',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
          })
        : new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' })

  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => x0 + f * (x1 - x0))

  return (
    <div className="sn-card sn-reveal" style={{ '--d': 5 }}>
      <CardHead icon="chart" tone="indigo" title="Points Over Time" as="h3">
        <span className="sn-label">Tile points per team</span>
      </CardHead>
      <div className="mb-4 flex flex-wrap gap-x-5 gap-y-2">
        {series.map((s) => (
          <span key={s.name} className="inline-flex items-center gap-2 text-sm text-slate-300">
            <span
              className="h-[3px] w-4 rounded-full"
              style={{ background: s.color, boxShadow: `0 0 8px ${s.color}` }}
            />
            {s.name}
          </span>
        ))}
      </div>
      <div className="overflow-x-auto">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        style={{ minWidth: 600, width: '100%', fontFamily: 'var(--sn-mono)' }}
      >
        {[0, 0.25, 0.5, 0.75, 1].map((f) => {
          const y = sy(f * maxV)
          return (
            <line
              key={f}
              x1={padL}
              x2={W - padR}
              y1={y}
              y2={y}
              stroke="rgba(148,163,184,0.14)"
              strokeWidth="1"
            />
          )
        })}
        {ticks.map((t, i) => (
          <g key={i}>
            <line x1={sx(t)} x2={sx(t)} y1={H - padB} y2={H - padB + 5} stroke="rgba(148,163,184,0.14)" />
            <text
              x={sx(t)}
              y={H - padB + 18}
              fill="#64748b"
              fontSize="10"
              textAnchor={i === 0 ? 'start' : i === ticks.length - 1 ? 'end' : 'middle'}
            >
              {fmtTime(t)}
            </text>
          </g>
        ))}
        {[0, 0.5, 1].map((f) => (
          <text
            key={f}
            x={padL - 8}
            y={sy(f * maxV) + 3}
            fill="#64748b"
            fontSize="10"
            textAnchor="end"
          >
            {Math.round(f * maxV)}
          </text>
        ))}
        {series.map((s) => (
          <polyline
            key={s.name}
            points={s.pts.map((p) => `${sx(p.t)},${sy(p.v)}`).join(' ')}
            fill="none"
            stroke={s.color}
            strokeWidth="2"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ))}
      </svg>
      </div>
    </div>
  )
}
