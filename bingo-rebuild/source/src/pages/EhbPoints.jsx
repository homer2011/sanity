import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useEvent } from '../context/EventContext.jsx'
import {
  getTeams,
  getTeamMembers,
  getBossEhb,
  getBossMapping,
  getKcSnapshots,
  getDrops,
  getBoard,
  getTileItems,
  getBossItems,
} from '../api.js'
import { Loading, ErrorBox, Empty } from '../components/Status.jsx'
import {
  buildEhbRateMap,
  resolveEhbRate,
  buildRsnToTeam,
  buildItemPointsMap,
  computeDropTiles,
  normName,
} from '../lib/bingo.js'
import { EMPTY_META, loadBoardMeta, useLevelGate } from '../lib/levels.js'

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
  '#f472b6',
  '#a3e635',
]

function fmtDateTime(t) {
  const d = new Date(t)
  if (Number.isNaN(d.getTime())) return '—'
  const pad = (n) => String(n).padStart(2, '0')
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export default function EhbPoints() {
  const { selectedEventId, selectedEvent } = useEvent()
  const [teams, setTeams] = useState([])
  const [members, setMembers] = useState([])
  const [ehb, setEhb] = useState([])
  const [mapping, setMapping] = useState([])
  const [snapshots, setSnapshots] = useState([])
  const [drops, setDrops] = useState([])
  const [board, setBoard] = useState([])
  const [tileItems, setTileItems] = useState([])
  const [bossItems, setBossItems] = useState([])
  const [meta, setMeta] = useState(EMPTY_META)

  const [showEhb, setShowEhb] = useState(true)
  const [showPoints, setShowPoints] = useState(true)
  const [hiddenTeams, setHiddenTeams] = useState(() => new Set())

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    Promise.all([
      getTeams(selectedEventId),
      getTeamMembers(selectedEventId),
      getBossEhb(selectedEventId),
      getBossMapping(),
      getKcSnapshots(selectedEventId),
      getDrops(selectedEventId),
      getBoard(selectedEventId),
      getTileItems(selectedEventId),
      getBossItems(selectedEventId),
      loadBoardMeta(selectedEventId),
    ])
      .then(([t, m, e, map, snaps, d, b, ti, bi, bm]) => {
        if (!active) return
        setTeams(t)
        setMembers(m)
        setEhb(e)
        setMapping(map)
        setSnapshots(snaps || [])
        setDrops(d)
        setBoard(b)
        setTileItems(ti)
        setBossItems(bi)
        setMeta(bm)
      })
      .catch((err) => active && setError(err.message || String(err)))
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [selectedEventId])

  const rsnToTeam = useMemo(() => buildRsnToTeam(members), [members])
  const rateMap = useMemo(() => buildEhbRateMap(ehb), [ehb])
  const itemPointsMap = useMemo(() => buildItemPointsMap(bossItems), [bossItems])

  // Levels boards: a drop only counts for tiles on levels its team had unlocked.
  const { drops: gatedDrops } = useLevelGate({
    meta,
    board,
    drops,
    members,
    tileItems,
    itemPointsMap,
  })

  // Stable line color per team (indexed into the FULL team list, so hiding a
  // team doesn't recolor the others).
  const colorByTeam = useMemo(() => {
    const m = {}
    teams.forEach((t, i) => (m[t.id] = CHART_COLORS[i % CHART_COLORS.length]))
    return m
  }, [teams])

  function toggleTeam(id) {
    setHiddenTeams((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  // display name + every RSN variant -> team id (drops use display names).
  const nameToTeam = useMemo(() => {
    const map = {}
    members.forEach((m) => {
      ;[m.displayName, m.rsn, m.mainRSN, m.altRSN, m.alt2RSN].forEach((n) => {
        if (n) map[normName(n)] = m.team_id
      })
    })
    return map
  }, [members])

  const start = selectedEvent ? new Date(selectedEvent.start_date) : null
  const end = selectedEvent ? new Date(selectedEvent.end_date) : null
  const startMs =
    start && !Number.isNaN(start.getTime()) ? start.getTime() : null

  // EHB over time. Each snapshot already holds cumulative KC gains, so every
  // snapshot maps to that team's EHB-to-date at that moment (no re-summing).
  const ehbByTeam = useMemo(() => {
    const series = {}
    teams.forEach((t) => {
      series[t.id] = startMs != null ? [{ t: startMs, v: 0 }] : []
    })
    for (const snap of snapshots) {
      const ts = new Date(snap.time).getTime()
      if (Number.isNaN(ts)) continue
      const teamEhb = {}
      for (const [rsn, gains] of Object.entries(snap.kc || {})) {
        const tid = rsnToTeam[normName(rsn)]
        if (tid == null || !(tid in series)) continue
        let sum = 0
        for (const [boss, kcVal] of Object.entries(gains || {})) {
          const rate = resolveEhbRate(boss, mapping, ehb, rateMap)
          if (rate > 0) sum += (Number(kcVal) || 0) / rate
        }
        teamEhb[tid] = (teamEhb[tid] || 0) + sum
      }
      Object.keys(series).forEach((tid) => {
        series[tid].push({ t: ts, v: teamEhb[tid] || 0 })
      })
    }
    return series
  }, [snapshots, teams, rsnToTeam, mapping, ehb, rateMap, startMs])

  // A drop belongs to the team of its submitter (matches the frontpage chart).
  const teamDrops = useMemo(() => {
    const map = {}
    teams.forEach((t) => (map[t.id] = []))
    gatedDrops.forEach((d) => {
      const tid = nameToTeam[normName(d.submitter)]
      if (tid && map[tid]) map[tid].push(d)
    })
    return map
  }, [teams, gatedDrops, nameToTeam])

  // Cumulative tile-points per team over drop review time (frontpage series).
  const pointsByTeam = useMemo(() => {
    const series = {}
    teams.forEach((t) => {
      series[t.id] = startMs != null ? [{ t: startMs, v: 0 }] : []
    })
    teams.forEach((t) => {
      const ds = (teamDrops[t.id] || [])
        .slice()
        .sort((a, b) => new Date(a.reviewedDate) - new Date(b.reviewedDate))
      let cum = 0
      for (const d of ds) {
        const ts = new Date(d.reviewedDate).getTime()
        if (Number.isNaN(ts)) continue
        const { tilePoints } = computeDropTiles(d.notes, tileItems, board, itemPointsMap, d._allowed)
        cum += tilePoints
        series[t.id].push({ t: ts, v: cum })
      }
    })
    return series
  }, [teams, teamDrops, tileItems, board, itemPointsMap, startMs])

  const chartTeams = useMemo(
    () => teams.filter((t) => !hiddenTeams.has(t.id)),
    [teams, hiddenTeams],
  )

  const latestEhb = useMemo(() => {
    const m = {}
    teams.forEach((t) => {
      const pts = ehbByTeam[t.id] || []
      m[t.id] = pts.length ? pts[pts.length - 1].v : 0
    })
    return m
  }, [teams, ehbByTeam])

  const totalPoints = useMemo(() => {
    const m = {}
    teams.forEach((t) => {
      const pts = pointsByTeam[t.id] || []
      m[t.id] = pts.length ? pts[pts.length - 1].v : 0
    })
    return m
  }, [teams, pointsByTeam])

  // Debug: one row per distinct EHB snapshot timestamp, with each team's value.
  const ehbSnapshotRows = useMemo(() => {
    const times = []
    const seen = new Set()
    Object.values(ehbByTeam).forEach((pts) => {
      pts.forEach((p) => {
        if (startMs != null && p.t === startMs) return
        if (!seen.has(p.t)) {
          seen.add(p.t)
          times.push(p.t)
        }
      })
    })
    times.sort((a, b) => a - b)
    return times.map((t) => {
      const row = { t }
      teams.forEach((team) => {
        const pts = ehbByTeam[team.id] || []
        const found = pts.find((p) => p.t === t)
        row[team.id] = found ? found.v : null
      })
      return row
    })
  }, [ehbByTeam, teams, startMs])

  // Debug: one row per drop (chronological) with its tile-points and the
  // running cumulative for that team.
  const pointsDropRows = useMemo(() => {
    const flat = []
    teams.forEach((t) => {
      ;(teamDrops[t.id] || []).forEach((d) => flat.push({ teamId: t.id, d }))
    })
    flat.sort((a, b) => new Date(a.d.reviewedDate) - new Date(b.d.reviewedDate))
    const cum = {}
    teams.forEach((t) => (cum[t.id] = 0))
    const rows = []
    for (const { teamId, d } of flat) {
      const ts = new Date(d.reviewedDate).getTime()
      if (Number.isNaN(ts)) continue
      const { tilePoints } = computeDropTiles(d.notes, tileItems, board, itemPointsMap, d._allowed)
      cum[teamId] += tilePoints
      rows.push({
        t: ts,
        teamId,
        submitter: d.submitter,
        notes: d.notes,
        tilePoints,
        cum: cum[teamId],
      })
    }
    return rows
  }, [teams, teamDrops, tileItems, board, itemPointsMap])

  if (loading) return <Loading />
  if (error) return <ErrorBox message={error} />

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="sn-page-title">Team EHB v Points</h1>
        <Link to="/stats" className="text-sm text-sn-cyan hover:underline">
          ← Back to Stats
        </Link>
      </div>

      <div className="space-y-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-sm text-slate-400">Teams:</span>
          {teams.map((t) => {
            const visible = !hiddenTeams.has(t.id)
            const color = colorByTeam[t.id]
            return (
              <button
                key={t.id}
                onClick={() => toggleTeam(t.id)}
                className={`px-3 py-1 rounded-full border text-sm font-medium transition-opacity ${
                  visible ? '' : 'opacity-40'
                }`}
                style={{ borderColor: color, color }}
                title={visible ? 'Click to hide this team' : 'Click to show this team'}
              >
                {visible ? '●' : '○'} {t.name}
              </button>
            )
          })}
        </div>
        <div className="flex items-center gap-4 flex-wrap">
          <label className="flex items-center gap-2 text-sm cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showEhb}
              onChange={(e) => setShowEhb(e.target.checked)}
            />
            EHB (hours)
          </label>
          <label className="flex items-center gap-2 text-sm cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showPoints}
              onChange={(e) => setShowPoints(e.target.checked)}
            />
            Points
          </label>
        </div>
      </div>

      <EhbPointsChart
        teams={chartTeams}
        ehbByTeam={ehbByTeam}
        pointsByTeam={pointsByTeam}
        colorByTeam={colorByTeam}
        showEhb={showEhb}
        showPoints={showPoints}
        hasEhbData={snapshots.length > 0}
        hasPointsData={drops.length > 0}
        start={start}
        end={end}
      />

      {snapshots.length === 0 && (
        <p className="text-sm text-slate-400 text-center">
          No EHB snapshots recorded yet — the first one appears after the next
          WiseOldMan KC sync (hourly, or trigger it from the Builder).
        </p>
      )}

      <div className="sn-card p-6">
        <h2 className="sn-section-title mb-4 text-center">
          Current Standings
        </h2>
        <div className="overflow-x-auto">
          <table className="sn-table w-full text-sm">
            <thead>
              <tr className="text-left">
                <th className="px-4 py-3">Team</th>
                <th className="px-4 py-3 text-right">EHB (latest)</th>
                <th className="px-4 py-3 text-right">Points</th>
                <th className="px-4 py-3 text-right">Pts / EHB</th>
              </tr>
            </thead>
            <tbody>
              {teams.map((t) => {
                const e = latestEhb[t.id] || 0
                const p = totalPoints[t.id] || 0
                return (
                  <tr
                    key={t.id}
                    className="hover:bg-sn-hover"
                  >
                    <td className="px-4 py-3">
                      <span className="flex items-center gap-2">
                        {t.image_url ? (
                          <img
                            src={t.image_url}
                            alt={t.name}
                            className="w-6 h-6 rounded object-cover"
                          />
                        ) : null}
                        {t.name}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">{e.toFixed(2)}</td>
                    <td className="px-4 py-3 text-right text-amber-400">
                      {Math.round(p)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {e > 0 ? (p / e).toFixed(2) : '—'}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-slate-400 mt-3">
          Pts / EHB = points earned per efficient hour. Higher means the team is
          ahead of the expected hour cost of its tiles.
        </p>
      </div>

      <details className="sn-card p-6">
        <summary className="cursor-pointer text-lg font-bold text-sn-cyan select-none">
          Debug: EHB &amp; Points data points ({ehbSnapshotRows.length} snapshots ·{' '}
          {pointsDropRows.length} drops)
        </summary>

        <div className="mt-4 space-y-6">
          <div>
            <h3 className="sn-label mb-2">
              EHB snapshots (one row per WOM sync timestamp)
            </h3>
            <div className="overflow-x-auto">
              <table className="sn-table w-full text-xs">
                <thead>
                  <tr className="text-left">
                    <th className="px-3 py-2">Snapshot time</th>
                    {teams.map((t) => (
                      <th key={t.id} className="px-3 py-2 text-right">
                        {t.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {ehbSnapshotRows.map((row) => (
                    <tr key={row.t} className="border-b border-sn-line-soft">
                      <td className="px-3 py-2 text-slate-300">
                        {fmtDateTime(row.t)}
                      </td>
                      {teams.map((t) => (
                        <td key={t.id} className="px-3 py-2 text-right">
                          {row[t.id] != null ? row[t.id].toFixed(2) : '—'}
                        </td>
                      ))}
                    </tr>
                  ))}
                  {ehbSnapshotRows.length === 0 && (
                    <tr>
                      <td
                        colSpan={teams.length + 1}
                        className="px-3 py-2 text-slate-500 text-center"
                      >
                        No snapshots recorded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div>
            <h3 className="sn-label mb-2">
              Points timeline (one row per drop, cumulative per team)
            </h3>
            <div className="overflow-x-auto">
              <table className="sn-table w-full text-xs">
                <thead>
                  <tr className="text-left">
                    <th className="px-3 py-2">Time</th>
                    <th className="px-3 py-2">Team</th>
                    <th className="px-3 py-2">Drop</th>
                    <th className="px-3 py-2 text-right">Tile Pts</th>
                    <th className="px-3 py-2 text-right">Cum. Team Pts</th>
                  </tr>
                </thead>
                <tbody>
                  {pointsDropRows.map((r, i) => (
                    <tr key={i} className="border-b border-sn-line-soft">
                      <td className="px-3 py-2 text-slate-300">
                        {fmtDateTime(r.t)}
                      </td>
                      <td className="px-3 py-2">
                        {teams.find((t) => t.id === r.teamId)?.name ?? '—'}
                      </td>
                      <td className="px-3 py-2">{r.notes}</td>
                      <td className="px-3 py-2 text-right text-sn-cyan">
                        {r.tilePoints.toFixed(2)}
                      </td>
                      <td className="px-3 py-2 text-right text-amber-400">
                        {r.cum.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                  {pointsDropRows.length === 0 && (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-3 py-2 text-slate-500 text-center"
                      >
                        No drops yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </details>
    </div>
  )
}

function EhbPointsChart({
  teams,
  ehbByTeam,
  pointsByTeam,
  colorByTeam,
  showEhb,
  showPoints,
  hasEhbData,
  hasPointsData,
  start,
  end,
}) {
  if (teams.length === 0) {
    return (
      <div className="sn-card p-6">
        <h3 className="sn-section-title mb-4 text-center">
          EHB v Points Over Time
        </h3>
        <Empty message="All teams are hidden — toggle a team back on." />
      </div>
    )
  }

  const ehbVisible = showEhb && hasEhbData
  const pointsVisible = showPoints && hasPointsData

  if (!ehbVisible && !pointsVisible) {
    return (
      <div className="sn-card p-6">
        <h3 className="sn-section-title mb-4 text-center">
          EHB v Points Over Time
        </h3>
        <Empty message="No data to chart yet." />
      </div>
    )
  }

  const series = teams.map((t) => ({
    id: t.id,
    name: t.name,
    color: colorByTeam[t.id] || '#22d3ee',
    ehb: ehbByTeam[t.id] || [],
    points: pointsByTeam[t.id] || [],
  }))

  const nowMs = Date.now()
  const endMs = end && !Number.isNaN(end.getTime()) ? end.getTime() : nowMs
  const allTs = series.flatMap((s) => [
    ...(ehbVisible ? s.ehb.map((p) => p.t) : []),
    ...(pointsVisible ? s.points.map((p) => p.t) : []),
  ])
  const x0 =
    start && !Number.isNaN(start.getTime())
      ? start.getTime()
      : Math.min(...allTs.filter((t) => !Number.isNaN(t)))
  const x1 = Math.min(nowMs, endMs)
  if (x1 <= x0) {
    return (
      <div className="sn-card p-6">
        <h3 className="sn-section-title mb-4 text-center">
          EHB v Points Over Time
        </h3>
        <Empty message="No data to chart yet." />
      </div>
    )
  }

  const maxEhb = ehbVisible
    ? Math.max(1, ...series.flatMap((s) => s.ehb.map((p) => p.v)))
    : 1
  const maxPoints = pointsVisible
    ? Math.max(1, ...series.flatMap((s) => s.points.map((p) => p.v)))
    : 1

  const W = 760
  const H = 340
  const padL = 50
  const padR = 50
  const padT = 20
  const padB = 30

  const sx = (t) => padL + ((t - x0) / (x1 - x0)) * (W - padL - padR)
  const syLeft = (v) => H - padB - (v / maxEhb) * (H - padT - padB)
  const syRight = (v) => H - padB - (v / maxPoints) * (H - padT - padB)

  const spanHours = (x1 - x0) / 36e5
  const fmtTime = (t) =>
    spanHours < 48
      ? new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' })

  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => x0 + f * (x1 - x0))

  return (
    <div className="sn-card p-6 overflow-x-auto">
      <h3 className="sn-section-title mb-4 text-center">
        EHB v Points Over Time
      </h3>
      <p className="text-xs text-center text-slate-400 mb-2">
        Solid = EHB (left axis) · Dashed = Points (right axis)
      </p>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ minWidth: 600, width: '100%' }}>
        {[0, 0.25, 0.5, 0.75, 1].map((f) => {
          const y = syLeft(f * maxEhb)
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
            <line
              x1={sx(t)}
              x2={sx(t)}
              y1={H - padB}
              y2={H - padB + 5}
              stroke="rgba(148,163,184,0.14)"
            />
            <text
              x={sx(t)}
              y={H - padB + 18}
              fill="#64748b"
              fontSize="10"
              textAnchor="middle"
            >
              {fmtTime(t)}
            </text>
          </g>
        ))}
        {ehbVisible &&
          [0, 0.5, 1].map((f) => (
            <text
              key={`l${f}`}
              x={padL - 8}
              y={syLeft(f * maxEhb) + 3}
              fill="#22d3ee"
              fontSize="10"
              textAnchor="end"
            >
              {Math.round(f * maxEhb * 10) / 10}
            </text>
          ))}
        {pointsVisible &&
          [0, 0.5, 1].map((f) => (
            <text
              key={`r${f}`}
              x={W - padR + 8}
              y={syRight(f * maxPoints) + 3}
              fill="#fbbf24"
              fontSize="10"
              textAnchor="start"
            >
              {Math.round(f * maxPoints)}
            </text>
          ))}
        {series.map((s) => (
          <g key={s.id}>
            {ehbVisible && s.ehb.length > 1 && (
              <polyline
                points={s.ehb.map((p) => `${sx(p.t)},${syLeft(p.v)}`).join(' ')}
                fill="none"
                stroke={s.color}
                strokeWidth="2"
              />
            )}
            {pointsVisible && s.points.length > 1 && (
              <polyline
                points={s.points
                  .map((p) => `${sx(p.t)},${syRight(p.v)}`)
                  .join(' ')}
                fill="none"
                stroke={s.color}
                strokeWidth="2"
                strokeDasharray="5,4"
              />
            )}
          </g>
        ))}
      </svg>
      <div className="flex flex-wrap gap-3 mt-3 justify-center">
        {series.map((s) => (
          <span key={s.id} className="text-xs" style={{ color: s.color }}>
            ● {s.name}
          </span>
        ))}
      </div>
    </div>
  )
}
