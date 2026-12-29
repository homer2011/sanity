import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useEvent } from '../context/EventContext.jsx'
import {
  getTeams,
  getTeamMembers,
  getRsnKc,
  getBossEhb,
  getBoard,
  getTileItems,
  getBossItems,
  getDrops,
  getBossMapping,
  getUsersRsns,
} from '../api.js'
import { Loading, ErrorBox, Empty } from '../components/Status.jsx'
import { buildItemPointsMap, buildRsnToTeam, computeDropAllocation, computeTeamTileProgress, normName, resolveEhbRate, splitList, titleCaseBoss, toSnakeCase } from '../lib/bingo.js'
import { EMPTY_META, levelStatus, loadBoardMeta, tileLabel, tileLevel, tileSlot, useLevelGate } from '../lib/levels.js'

export default function Stats() {
  const { selectedEventId } = useEvent()
  const [kc, setKc] = useState([])
  const [teams, setTeams] = useState([])
  const [members, setMembers] = useState([])
  const [ehb, setEhb] = useState([])
  const [mapping, setMapping] = useState([])
  const [drops, setDrops] = useState([])
  const [board, setBoard] = useState([])
  const [tileItems, setTileItems] = useState([])
  const [bossItems, setBossItems] = useState([])
  const [allUsers, setAllUsers] = useState([])
  const [meta, setMeta] = useState(EMPTY_META)

  const [tab, setTab] = useState('ehb')
  const [boss, setBoss] = useState('')
  const [teamBoss, setTeamBoss] = useState('')
  const [teamFilter, setTeamFilter] = useState('ALL')
  const [tileTeamId, setTileTeamId] = useState('')
  const [ehbQuery, setEhbQuery] = useState('')
  const [ehbSort, setEhbSort] = useState({ key: 'totalEhb', dir: 'desc' })
  const [indSort, setIndSort] = useState({ key: 'kcSum', dir: 'desc' })

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    Promise.all([
      getTeams(selectedEventId),
      getTeamMembers(selectedEventId),
      getRsnKc(selectedEventId),
      getBossEhb(selectedEventId),
      getBoard(selectedEventId),
      getTileItems(selectedEventId),
      getBossItems(selectedEventId),
      getDrops(selectedEventId),
      getBossMapping(),
      getUsersRsns().catch(() => []),
      loadBoardMeta(selectedEventId),
    ])
      .then(([t, m, k, e, b, ti, bi, d, map, users, bm]) => {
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
        setAllUsers(users)
        setMeta(bm)
        setTileTeamId((prev) => (prev ? prev : t[0] ? t[0].id : ''))
      })
      .catch((err) => active && setError(err.message || String(err)))
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [selectedEventId])

  const rsnToTeam = useMemo(() => buildRsnToTeam(members), [members])
  const teamById = useMemo(() => {
    const m = {}
    teams.forEach((t) => (m[t.id] = t))
    return m
  }, [teams])

  // Resolve any name variant (displayName, rsn, mainRSN, altRSN, alt2RSN) to the main
  // display name. Team members take precedence; the full user list covers
  // players who aren't on a current team.
  const nameToDisplay = useMemo(() => {
    const map = {}
    members.forEach((m) => {
      ;[m.displayName, m.rsn, m.mainRSN, m.altRSN, m.alt2RSN].forEach((n) => {
        if (n) map[normName(n)] = m.displayName
      })
    })
    allUsers.forEach((u) => {
      ;[u.displayName, u.mainRSN, u.altRSN, u.alt2RSN].forEach((n) => {
        if (n && !map[normName(n)]) map[normName(n)] = u.displayName
      })
    })
    return map
  }, [members, allUsers])

  const bossColumns = useMemo(() => {
    const row = kc[0]
    return row ? Object.keys(row).filter((k) => k !== 'RSN') : []
  }, [kc])

  // Resolve the EHB rate (efficient kills per hour) for a KC column (WOM metric).
  function ehbForColumn(col) {
    return resolveEhbRate(col, mapping, ehb)
  }

  const ehbByColumn = useMemo(() => {
    const m = {}
    bossColumns.forEach((c) => (m[c] = ehbForColumn(c)))
    return m
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bossColumns, mapping, ehb])

  // EHB = KC / rate (the rate is efficient kills per hour).
  const ehbFromKc = (kcVal, col) => {
    const rate = ehbByColumn[col] || 0
    return rate > 0 ? (Number(kcVal) || 0) / rate : 0
  }

  const itemPointsMap = useMemo(() => buildItemPointsMap(bossItems), [bossItems])

  // Levels boards: a drop only counts for tiles on levels its team had unlocked.
  const { state: levelState, drops: gatedDrops } = useLevelGate({
    meta,
    board,
    drops,
    members,
    tileItems,
    itemPointsMap,
  })

  // Per-player tile points, matching the front-page "Top 5 Points": the drop's
  // tile-point value is split across member_names (the submitter is credited
  // only when no member_names are listed). Names are canonicalized to the
  // roster display name so RSN vs display name match.
  const playerPoints = useMemo(() => {
    const map = {}
    for (const d of gatedDrops) {
      const { perMember } = computeDropAllocation(
        d.notes,
        d.submitter,
        d.member_names,
        tileItems,
        board,
        itemPointsMap,
        d._allowed,
      )
      const members = splitList(d.member_names).map(normName)
      const credited = new Set(members)
      if (members.length === 0 && d.submitter) credited.add(normName(d.submitter))
      credited.forEach((n) => {
        if (!n) return
        const canonical = nameToDisplay[n] || n
        map[canonical] = (map[canonical] || 0) + perMember
      })
    }
    return map
  }, [gatedDrops, tileItems, board, itemPointsMap, nameToDisplay])

  const playerRows = useMemo(() => {
    // One row per bingo team member (deduplicated; KC merged across the
    // member's RSN variants so display name and RSN rows don't duplicate).
    return members.map((m) => {
      const variants = [m.displayName, m.rsn, m.mainRSN, m.altRSN, m.alt2RSN]
        .filter(Boolean)
        .map(normName)
      const rows = kc.filter((row) => variants.includes(normName(row.RSN)))
      const mergedKc = {}
      rows.forEach((row) => {
        bossColumns.forEach((c) => {
          mergedKc[c] = (Number(mergedKc[c]) || 0) + (Number(row[c]) || 0)
        })
      })
      const totalEhb = bossColumns.reduce(
        (sum, c) => sum + ehbFromKc(mergedKc[c], c),
        0,
      )
      return {
        rsn: m.rsn || m.mainRSN || m.displayName,
        displayName: m.displayName,
        teamId: m.team_id,
        totalEhb,
        points: playerPoints[m.displayName] || 0,
        kc: mergedKc,
      }
    })
  }, [members, kc, bossColumns, ehbByColumn, playerPoints])

  // Search + sort for the Total EHB table.
  const ehbRows = useMemo(() => {
    const q = ehbQuery.trim().toLowerCase()
    const filtered = q
      ? playerRows.filter((r) =>
          [r.displayName, r.rsn, teamById[r.teamId]?.name]
            .filter(Boolean)
            .join(' ')
            .toLowerCase()
            .includes(q),
        )
      : playerRows
    return [...filtered].sort((a, b) => {
      const dir = ehbSort.dir === 'asc' ? 1 : -1
      const av = a[ehbSort.key]
      const bv = b[ehbSort.key]
      const cmp =
        typeof av === 'number' && typeof bv === 'number'
          ? av - bv
          : String(av ?? '').localeCompare(String(bv ?? ''))
      return cmp * dir
    })
  }, [playerRows, ehbQuery, ehbSort, teamById])

  function toggleEhbSort(key) {
    setEhbSort((s) =>
      s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'desc' },
    )
  }

  const teamRows = useMemo(() => {
    const map = {}
    teams.forEach((t) => (map[t.id] = { id: t.id, name: t.name, image: t.image_url, kc: 0, ehb: 0 }))
    kc.forEach((row) => {
      const tid = rsnToTeam[normName(row.RSN)]
      if (!tid || !map[tid]) return
      const totalKc = bossColumns.reduce((s, c) => s + (Number(row[c]) || 0), 0)
      const totalEhb = bossColumns.reduce(
        (s, c) => s + ehbFromKc(row[c], c),
        0,
      )
      map[tid].kc += totalKc
      map[tid].ehb += totalEhb
    })
    return Object.values(map)
  }, [teams, kc, bossColumns, ehbByColumn, rsnToTeam])

  // Per-team KC + EHB for the single boss selected in the Team KC tab.
  const teamBossRows = useMemo(() => {
    const col = teamBoss
      ? bossColumns.find((c) => titleCaseBoss(c) === teamBoss)
      : null
    if (!col) return []
    const map = {}
    teams.forEach((t) => (map[t.id] = { id: t.id, name: t.name, image: t.image_url, kc: 0, ehb: 0 }))
    kc.forEach((row) => {
      const tid = rsnToTeam[normName(row.RSN)]
      if (!tid || !map[tid]) return
      const kcVal = Number(row[col]) || 0
      map[tid].kc += kcVal
      map[tid].ehb += ehbFromKc(kcVal, col)
    })
    return Object.values(map)
      .filter((t) => t.kc > 0)
      .sort((a, b) => b.kc - a.kc)
  }, [teams, kc, rsnToTeam, bossColumns, teamBoss, ehbByColumn])

  const bossOptions = useMemo(
    () => bossColumns.map((c) => titleCaseBoss(c)).sort(),
    [bossColumns],
  )

  // Reverse mapping: normalized boss (tile) name -> WOM metrics.
  const metricsByBoss = useMemo(() => {
    const map = {}
    mapping.forEach((m) => {
      const key = normName(m.boss_name)
      if (!map[key]) map[key] = []
      map[key].push(m.wom_metric)
    })
    return map
  }, [mapping])

  const nameToTeam = useMemo(() => {
    const map = {}
    members.forEach((m) => {
      ;[m.displayName, m.rsn, m.mainRSN, m.altRSN, m.alt2RSN].forEach((n) => {
        if (n) map[normName(n)] = m.team_id
      })
    })
    return map
  }, [members])

  const tileTeamDrops = useMemo(() => {
    if (!tileTeamId) return []
    return gatedDrops.filter(
      (d) => nameToTeam[normName(d.submitter)] === Number(tileTeamId),
    )
  }, [gatedDrops, nameToTeam, tileTeamId])

  const tileProgressForTeam = useMemo(
    () => computeTeamTileProgress(tileTeamDrops, tileItems, board, itemPointsMap),
    [tileTeamDrops, tileItems, board, itemPointsMap],
  )

  const teamKcByMetric = useMemo(() => {
    const map = {}
    if (!tileTeamId) return map
    kc.forEach((row) => {
      if (rsnToTeam[normName(row.RSN)] !== Number(tileTeamId)) return
      bossColumns.forEach((c) => {
        map[c] = (map[c] || 0) + (Number(row[c]) || 0)
      })
    })
    return map
  }, [kc, rsnToTeam, bossColumns, tileTeamId])

  // Expected-hours comparison per tile for the selected team. Levels boards:
  // only the revealed levels, in board order.
  const tileEhbRows = useMemo(() => {
    const settings = meta.settings
    const visible = board
      .map((tile, idx) => ({ tile, idx }))
      .filter(
        ({ tile, idx }) =>
          !levelState || tileLevel(tile, idx, settings) < levelState.revealed,
      )
      .sort((a, b) =>
        levelState ? tileSlot(a.tile, a.idx) - tileSlot(b.tile, b.idx) : 0,
      )
    return visible.map(({ tile, idx }) => {
      const locked =
        !!levelState &&
        levelStatus(levelState, Number(tileTeamId), tileLevel(tile, idx, settings)) ===
          'locked'
      const metrics = metricsByBoss[normName(tile.text)] || [toSnakeCase(tile.text)]
      let tileEhb = 0
      metrics.forEach((metric) => {
        const kcVal = teamKcByMetric[metric] || 0
        const rate = resolveEhbRate(metric, mapping, ehb)
        if (rate > 0 && kcVal > 0) tileEhb += kcVal / rate
      })
      const expected = (Number(tile.points) || 0) / 3
      const ratio = expected > 0 ? tileEhb / expected : null
      const p = tileProgressForTeam.progress[tile.tile_id ?? tile.id]
      const raw = p ? p.raw : 0
      const req = Number(tile.dropOrPointReq) || 1
      const completed = p ? p.ratio >= 1 : false
      // Positive = lucky (fewer hours than expected), negative = unlucky (over).
      // Only meaningful for completed tiles.
      const luck = completed ? expected - tileEhb : null
      return {
        position: tileLabel(tile, idx, settings),
        text: tile.text,
        points: Number(tile.points) || 0,
        progress: raw,
        total: req,
        ehb: tileEhb,
        expected,
        ratio,
        luck,
        completed,
        locked,
        started: p ? p.count > 0 || p.raw > 0 : false,
      }
    })
  }, [board, metricsByBoss, teamKcByMetric, mapping, ehb, tileProgressForTeam, meta, levelState, tileTeamId])

  // Sum of lucky/unlucky hours across all tiles for the selected team.
  const luckTotals = useMemo(() => {
    let lucky = 0
    let unlucky = 0
    tileEhbRows.forEach((t) => {
      if (t.luck == null) return
      if (t.luck > 0) lucky += t.luck
      else if (t.luck < 0) unlucky += -t.luck
    })
    return { lucky, unlucky }
  }, [tileEhbRows])

  const activeBossCol = boss
    ? bossColumns.find((c) => titleCaseBoss(c) === boss)
    : bossColumns[0]

  // Sortable rows for the Individual KC table.
  const individualRows = useMemo(() => {
    const cols = activeBossCol ? [activeBossCol] : bossColumns
    const rows = playerRows
      .filter((r) => teamFilter === 'ALL' || r.teamId === Number(teamFilter))
      .map((r) => {
        const kcSum = cols.reduce((s, c) => s + (Number(r.kc[c]) || 0), 0)
        const ehbSum = cols.reduce((s, c) => s + ehbFromKc(r.kc[c], c), 0)
        return { ...r, kcSum, ehbSum }
      })
    rows.sort((a, b) => {
      const dir = indSort.dir === 'asc' ? 1 : -1
      const av = a[indSort.key]
      const bv = b[indSort.key]
      const cmp =
        typeof av === 'number' && typeof bv === 'number'
          ? av - bv
          : String(av ?? '').localeCompare(String(bv ?? ''))
      return cmp * dir
    })
    return rows
  }, [playerRows, teamFilter, activeBossCol, bossColumns, indSort])

  function toggleIndSort(key) {
    setIndSort((s) =>
      s.key === key
        ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: 'desc' },
    )
  }

  if (loading) return <Loading />
  if (error) return <ErrorBox message={error} />

  function TeamBadge({ team }) {
    if (!team) return '—'
    const image = team.image || team.image_url
    return (
      <span className="flex items-center gap-2">
        {image ? (
          <img src={image} alt={team.name} className="w-6 h-6 rounded object-cover" />
        ) : null}
        {team.name}
      </span>
    )
  }

  return (
    <div className="space-y-6">
      <h1 className="sn-page-title text-center">Stats</h1>

      <div className="text-center">
        <Link
          to="/stats/ehbpoints"
          className="text-sm text-sn-cyan hover:underline"
        >
          Team EHB v Points →
        </Link>
      </div>

      <div className="flex gap-2 items-center flex-wrap border-b border-sn-line pb-2">
        {[
          ['ehb', 'Total EHB'],
          ['team', 'Team KC'],
          ['individual', 'Individual KC'],
        ].map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`${
              tab === key
                ? 'sn-tab is-active'
                : 'sn-tab'
            }`}
          >
            {label}
          </button>
        ))}

        {tab === 'individual' && (
          <select
            value={boss}
            onChange={(e) => setBoss(e.target.value)}
            className="ml-auto sn-field p-2 text-sm"
          >
            <option value="">All bosses</option>
            {bossOptions.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        )}
      </div>

      {tab === 'ehb' && (
        <div className="sn-card p-6">
          <h2 className="sn-section-title mb-4 text-center">
            Total EHB — All Players
          </h2>
          <input
            type="text"
            value={ehbQuery}
            onChange={(e) => setEhbQuery(e.target.value)}
            placeholder="Search players or teams..."
            className="w-full p-2 mb-4 sn-field"
          />
          {playerRows.length === 0 ? (
            <Empty message="No players yet." />
          ) : (
            <div className="overflow-x-auto">
              <table className="sn-table w-full text-sm">
                <thead>
                  <tr className="text-left">
                    <th
                      className="px-4 py-3 cursor-pointer hover:text-white select-none"
                      onClick={() => toggleEhbSort('displayName')}
                    >
                      Player
                      {ehbSort.key === 'displayName'
                        ? ehbSort.dir === 'asc' ? ' ▲' : ' ▼'
                        : ''}
                    </th>
                    <th className="px-4 py-3">Team</th>
                    <th
                      className="px-4 py-3 text-right cursor-pointer hover:text-white select-none"
                      onClick={() => toggleEhbSort('totalEhb')}
                    >
                      EHB
                      {ehbSort.key === 'totalEhb'
                        ? ehbSort.dir === 'asc' ? ' ▲' : ' ▼'
                        : ''}
                    </th>
                    <th
                      className="px-4 py-3 text-right cursor-pointer hover:text-white select-none"
                      onClick={() => toggleEhbSort('points')}
                    >
                      Points
                      {ehbSort.key === 'points'
                        ? ehbSort.dir === 'asc' ? ' ▲' : ' ▼'
                        : ''}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {ehbRows.map((r) => (
                    <tr key={r.rsn} className="hover:bg-sn-hover">
                      <td className="px-4 py-3">
                        <Link
                          to={`/player/${encodeURIComponent(r.displayName)}`}
                          className="text-sn-cyan hover:underline"
                        >
                          {r.displayName}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <TeamBadge team={teamById[r.teamId]} />
                      </td>
                      <td className="px-4 py-3 text-right">{r.totalEhb.toFixed(2)}</td>
                      <td className="px-4 py-3 text-right text-amber-400">
                        {Math.round(r.points)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'team' && (
        <div className="space-y-6">
          <div className="sn-card p-6">
            <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
              <h2 className="sn-section-title text-center">
                {teamBoss ? `Team KC — ${teamBoss}` : 'Total EHB (All Bosses)'}
              </h2>
              <select
                value={teamBoss}
                onChange={(e) => setTeamBoss(e.target.value)}
                className="sn-field p-2 text-sm"
              >
                <option value="">All bosses</option>
                {bossOptions.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>
            {(teamBoss ? teamBossRows : teamRows).length === 0 ? (
              <Empty
                message={
                  teamBoss
                    ? 'No kills recorded for this boss yet.'
                    : 'No KC data recorded yet.'
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="sn-table w-full text-sm">
                  <thead>
                    <tr className="text-left">
                      <th className="px-4 py-3">Team</th>
                      <th className="px-4 py-3 text-right">KC</th>
                      <th className="px-4 py-3 text-right">EHB</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...(teamBoss ? teamBossRows : teamRows)]
                      .sort((a, b) => (teamBoss ? b.kc - a.kc : b.ehb - a.ehb))
                      .map((t) => (
                        <tr key={t.id} className="hover:bg-sn-hover">
                          <td className="px-4 py-3">
                            <TeamBadge team={t} />
                          </td>
                          <td className="px-4 py-3 text-right">{t.kc}</td>
                          <td className="px-4 py-3 text-right">{t.ehb.toFixed(2)}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="sn-card p-6">
            <div className="flex items-center justify-between gap-3 flex-wrap mb-2">
              <h2 className="sn-section-title text-center">
                Board Tile Status
              </h2>
              <select
                value={tileTeamId}
                onChange={(e) => setTileTeamId(e.target.value)}
                className="sn-field p-2 text-sm"
              >
                <option value="">Select team...</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            {!tileTeamId ? (
              <Empty message="Select a team to see tile status" />
            ) : (
              <>
                <p className="text-xs text-slate-400 mb-3">
                  EHB vs expected (points ÷ 3, so 100 pts ≈ 33 EHB): green = under
                  (lucky), neutral = ±15%, red = dry (over).
                </p>
                <div className="flex justify-center gap-6 mb-3 text-sm font-semibold">
                  <span className="text-emerald-400">
                    Lucky: +{luckTotals.lucky.toFixed(1)}h
                  </span>
                  <span className="text-rose-400">
                    Unlucky: -{luckTotals.unlucky.toFixed(1)}h
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="sn-table w-full text-sm">
                    <thead>
                      <tr className="text-left">
                        <th className="px-4 py-3">#</th>
                        <th className="px-4 py-3">Tile</th>
                        <th className="px-4 py-3 text-right">Pts</th>
                        <th className="px-4 py-3 text-right">Expected EHB</th>
                        <th className="px-4 py-3 text-right">EHB</th>
                        <th className="px-4 py-3 text-right">Hours ±</th>
                        <th className="px-4 py-3">Progress</th>
                        <th className="px-4 py-3">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {tileEhbRows.map((t) => (
                        <tr key={t.position} className="hover:bg-sn-hover">
                          <td className="px-4 py-3 text-sn-cyan font-bold">{t.position}</td>
                          <td className="px-4 py-3">{t.text}</td>
                          <td className="px-4 py-3 text-right text-amber-400">{t.points}</td>
                          <td className="px-4 py-3 text-right text-slate-400">{t.expected.toFixed(1)}</td>
                          <td
                            className={`px-4 py-3 text-right ${
                              t.ratio == null
                                ? ''
                                : t.ratio < 0.85
                                  ? 'text-emerald-400'
                                  : t.ratio > 1.15
                                    ? 'text-rose-400'
                                    : 'text-slate-200'
                            }`}
                            title={`Expected ≈ ${t.expected.toFixed(1)} EHB`}
                          >
                            {t.ehb.toFixed(2)}
                          </td>
                          <td
                            className={`px-4 py-3 text-right ${
                              t.luck == null
                                ? 'text-slate-600'
                                : t.luck > 0
                                  ? 'text-emerald-400'
                                  : t.luck < 0
                                    ? 'text-rose-400'
                                    : 'text-slate-400'
                            }`}
                          >
                            {t.luck == null
                              ? '—'
                              : `${t.luck > 0 ? '+' : ''}${t.luck.toFixed(1)}h`}
                          </td>
                          <td className="px-4 py-3">
                            {t.progress} / {t.total}
                          </td>
                          <td className="px-4 py-3">
                            {t.completed ? (
                              <span className="text-emerald-400">✓ Completed</span>
                            ) : t.locked ? (
                              <span className="text-slate-500">🔒 Level locked</span>
                            ) : t.started ? (
                              <span className="text-amber-500">In Progress</span>
                            ) : (
                              <span className="text-slate-500">Not Started</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {tab === 'individual' && (
        <div className="sn-card p-6">
          <h2 className="sn-section-title mb-4 text-center">
            Individual KC — {boss ? boss : 'All Bosses'}
          </h2>
          <div className="flex items-center gap-3 mb-4">
            <span className="text-sm text-sn-muted">Team:</span>
            <select
              value={teamFilter}
              onChange={(e) => setTeamFilter(e.target.value)}
              className="sn-field p-2 text-sm"
            >
              <option value="ALL">All Teams</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
          <div className="overflow-x-auto">
            <table className="sn-table w-full text-sm">
              <thead>
                <tr className="text-left">
                  <th
                    className="px-4 py-3 cursor-pointer hover:text-white select-none"
                    onClick={() => toggleIndSort('displayName')}
                  >
                    Player
                    {indSort.key === 'displayName'
                      ? indSort.dir === 'asc' ? ' ▲' : ' ▼'
                      : ''}
                  </th>
                  <th className="px-4 py-3">Team</th>
                  <th
                    className="px-4 py-3 text-right cursor-pointer hover:text-white select-none"
                    onClick={() => toggleIndSort('kcSum')}
                  >
                    KC
                    {indSort.key === 'kcSum'
                      ? indSort.dir === 'asc' ? ' ▲' : ' ▼'
                      : ''}
                  </th>
                  <th
                    className="px-4 py-3 text-right cursor-pointer hover:text-white select-none"
                    onClick={() => toggleIndSort('ehbSum')}
                  >
                    EHB
                    {indSort.key === 'ehbSum'
                      ? indSort.dir === 'asc' ? ' ▲' : ' ▼'
                      : ''}
                  </th>
                </tr>
              </thead>
              <tbody>
                {individualRows.map((r) => (
                  <tr key={r.rsn} className="hover:bg-sn-hover">
                    <td className="px-4 py-3">
                      <Link
                        to={`/player/${encodeURIComponent(r.displayName)}`}
                        className="text-sn-cyan hover:underline"
                      >
                        {r.displayName}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <TeamBadge team={teamById[r.teamId]} />
                    </td>
                    <td className="px-4 py-3 text-right">{r.kcSum}</td>
                    <td className="px-4 py-3 text-right">{r.ehbSum.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
