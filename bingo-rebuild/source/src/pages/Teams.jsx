import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useEvent } from '../context/EventContext.jsx'
import TileModal from '../components/TileModal.jsx'
import {
  getTeams,
  getTeamMembers,
  getBoard,
  getTileItems,
  getBossItems,
  getBossEhb,
  getRsnKc,
  getDrops,
  getBossMapping,
} from '../api.js'
import { Loading, ErrorBox, Empty } from '../components/Status.jsx'
import { HiddenLevel, LevelHeading } from '../components/Levels.jsx'
import {
  buildItemPointsMap,
  computeDropTiles,
  computeEhb,
  computeLineBonus,
  computeTeamTileProgress,
  normName,
  splitList,
  titleCaseBoss,
} from '../lib/bingo.js'
import {
  EMPTY_META,
  levelRows,
  levelStatus,
  loadBoardMeta,
  teamCompleted,
  useLevelGate,
} from '../lib/levels.js'

function splitTask(subText) {
  const idx = (subText || '').indexOf(' - ')
  if (idx === -1) return { taskName: subText || '', description: '' }
  return { taskName: subText.slice(0, idx), description: subText.slice(idx + 3) }
}

// One tile on the team board. `locked`: on a level this team can't score on yet.
function TeamTile({ tile, status, pct, locked = false, onClick }) {
  const { taskName } = splitTask(tile.sub_text)
  return (
    <button
      onClick={onClick}
      className={`sn-tile relative rounded-xl border overflow-hidden aspect-square w-full ${
        locked
          ? 'is-locked'
          : status === 'done'
            ? 'is-done'
            : status === 'started'
              ? 'is-started'
              : ''
      }`}
    >
      {tile.image_url ? (
        <img
          src={tile.image_url}
          alt={tile.text}
          className="absolute inset-0 w-full h-full object-cover"
          style={{
            filter: locked
              ? 'brightness(0.2) grayscale(100%)'
              : status === 'done'
                ? 'brightness(1)'
                : status === 'started'
                  ? 'brightness(0.6)'
                  : 'brightness(0.3) grayscale(100%)',
          }}
        />
      ) : null}
      <div
        className={`relative z-10 flex flex-col justify-between h-full p-2 bg-black/40 ${
          locked ? 'opacity-60' : ''
        }`}
      >
        <div>
          <span className="block text-xs text-sn-cyan break-words leading-tight">
            {tile.text}
          </span>
          <span className="block text-white break-words text-[10px] leading-tight">
            {taskName}
          </span>
        </div>
        <div className="space-y-1">
          <span className="block text-[10px] font-bold text-amber-400">
            {locked ? '🔒 ' : ''}
            {tile.points} pts
          </span>
          <div className="w-full h-1.5 rounded-full bg-black/40 overflow-hidden">
            <div className="sn-progress-fill" style={{ width: `${pct}%` }} />
          </div>
        </div>
      </div>
    </button>
  )
}

export default function Teams() {
  const { teamId } = useParams()
  const { selectedEventId } = useEvent()

  const [teams, setTeams] = useState([])
  const [members, setMembers] = useState([])
  const [board, setBoard] = useState([])
  const [tileItems, setTileItems] = useState([])
  const [bossItems, setBossItems] = useState([])
  const [ehb, setEhb] = useState([])
  const [kc, setKc] = useState([])
  const [drops, setDrops] = useState([])
  const [mapping, setMapping] = useState([])
  const [meta, setMeta] = useState(EMPTY_META)

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [selectedTeamId, setSelectedTeamId] = useState(null)
  const [selectedTile, setSelectedTile] = useState(null)
  const closeTile = useCallback(() => setSelectedTile(null), [])
  const [rankSort, setRankSort] = useState({ key: 'val', dir: 'desc' })

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    Promise.all([
      getTeams(selectedEventId),
      getTeamMembers(selectedEventId),
      getBoard(selectedEventId),
      getTileItems(selectedEventId),
      getBossItems(selectedEventId),
      getBossEhb(selectedEventId),
      getRsnKc(selectedEventId),
      getDrops(selectedEventId),
      getBossMapping(),
      loadBoardMeta(selectedEventId),
    ])
      .then(([t, m, b, ti, bi, e, k, d, map, bm]) => {
        if (!active) return
        setTeams(t)
        setMembers(m)
        setBoard(b)
        setTileItems(ti)
        setBossItems(bi)
        setEhb(e)
        setKc(k)
        setDrops(d)
        setMapping(map)
        setMeta(bm)
        // Another bingo has other teams
        setSelectedTeamId((prev) => (t.some((x) => x.id === prev) ? prev : t[0]?.id ?? null))
      })
      .catch((err) => active && setError(err.message || String(err)))
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [selectedEventId])

  useEffect(() => {
    if (teamId && teams.length) {
      const found = teams.find((t) => String(t.id) === String(teamId))
      if (found) setSelectedTeamId(found.id)
    }
  }, [teamId, teams])

  const itemPointsMap = useMemo(() => buildItemPointsMap(bossItems), [bossItems])
  const teamById = useMemo(() => {
    const m = {}
    teams.forEach((t) => (m[t.id] = t))
    return m
  }, [teams])

  const bossColumns = useMemo(() => {
    const row = kc[0]
    return row ? Object.keys(row).filter((k) => k !== 'RSN') : []
  }, [kc])

  const team = teamById[selectedTeamId]
  const roster = useMemo(
    () => members.filter((m) => m.team_id === selectedTeamId),
    [members, selectedTeamId],
  )

  // Levels boards: which tiles each drop counts for (Normal: drops unchanged).
  // Also maps displayName + RSN variants to team id (drops use display names).
  const {
    state: levelState,
    drops: gatedDrops,
    nameToTeam,
  } = useLevelGate({ meta, board, drops, members, tileItems, itemPointsMap })
  const settings = meta.settings

  const teamDrops = useMemo(() => {
    return gatedDrops.filter(
      (d) => nameToTeam[normName(d.submitter)] === selectedTeamId,
    )
  }, [gatedDrops, nameToTeam, selectedTeamId])

  const {
    progress: tileProgress,
    tilesDone,
    completedPoints,
    partialPoints,
  } = useMemo(
    () => computeTeamTileProgress(teamDrops, tileItems, board, itemPointsMap),
    [teamDrops, tileItems, board, itemPointsMap],
  )

  // Normal boards: bonus per completed row/column.
  const lineBonus = useMemo(
    () =>
      settings.isLevels
        ? null
        : computeLineBonus(board, tileProgress, settings.bonusPoints),
    [settings, board, tileProgress],
  )

  const playerEhb = useMemo(() => {
    const map = {}
    kc.forEach((row) => {
      map[normName(row.RSN)] = computeEhb(row, bossColumns, mapping, ehb)
    })
    return map
  }, [kc, bossColumns, mapping, ehb])

  const teamEhbValue = useMemo(() => {
    let sum = 0
    roster.forEach((m) => {
      const names = [m.rsn, m.mainRSN, m.altRSN, m.alt2RSN, m.displayName]
      for (const n of names) {
        if (n && playerEhb[normName(n)] != null) {
          sum += playerEhb[normName(n)]
          break
        }
      }
    })
    return sum
  }, [roster, playerEhb])

  // Per-player tile points (split tile contribution across credited members).
  const playerTilePoints = useMemo(() => {
    const map = {}
    teamDrops.forEach((d) => {
      const names = splitList(d.member_names)
      const { tilePoints } = computeDropTiles(
        d.notes,
        tileItems,
        board,
        itemPointsMap,
        d._allowed,
      )
      if (names.length) {
        const share = tilePoints / names.length
        names.forEach((n) => (map[normName(n)] = (map[normName(n)] || 0) + share))
      } else if (d.submitter) {
        map[normName(d.submitter)] =
          (map[normName(d.submitter)] || 0) + tilePoints
      }
    })
    return map
  }, [teamDrops, tileItems, board, itemPointsMap])

  const ehbRankings = useMemo(() => {
    const rows = roster.map((m) => {
      const name = m.displayName || m.rsn
      let val = 0
      for (const n of [m.rsn, m.mainRSN, m.altRSN, m.alt2RSN, m.displayName]) {
        if (n && playerEhb[normName(n)] != null) {
          val = playerEhb[normName(n)]
          break
        }
      }
      let pts = 0
      for (const n of [m.displayName, m.rsn, m.mainRSN, m.altRSN, m.alt2RSN]) {
        if (n && playerTilePoints[normName(n)] != null) {
          pts = playerTilePoints[normName(n)]
          break
        }
      }
      return { name, val, pts }
    })
    rows.sort((a, b) => {
      const dir = rankSort.dir === 'asc' ? 1 : -1
      const av = a[rankSort.key]
      const bv = b[rankSort.key]
      const cmp =
        typeof av === 'number' && typeof bv === 'number'
          ? av - bv
          : String(av ?? '').localeCompare(String(bv ?? ''))
      return cmp * dir
    })
    return rows
  }, [roster, playerEhb, playerTilePoints, rankSort])

  const teamBossKc = useMemo(() => {
    const rows = []
    bossColumns.forEach((col) => {
      let sum = 0
      kc.forEach((row) => {
        if (roster.some((m) => normName(m.rsn || m.displayName) === normName(row.RSN))) {
          sum += Number(row[col]) || 0
        }
      })
      if (sum > 0) rows.push({ boss: titleCaseBoss(col), kc: sum })
    })
    return rows.sort((a, b) => b.kc - a.kc)
  }, [bossColumns, kc, roster])

  if (loading) return <Loading />
  if (error) return <ErrorBox message={error} />

  function tileStatus(tile) {
    const p = tileProgress[tile.tile_id ?? tile.id]
    if (!p) return 'none'
    if (p.ratio >= 1) return 'done'
    if (p.count > 0 || p.raw > 0) return 'started'
    return 'none'
  }

  function tilePct(tile) {
    const p = tileProgress[tile.tile_id ?? tile.id]
    return p ? Math.round(p.ratio * 100) : 0
  }

  function toggleRankSort(key) {
    setRankSort((s) =>
      s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'desc' },
    )
  }

  const levelsDone = levelState ? teamCompleted(levelState, selectedTeamId) : 0
  const totalPoints = completedPoints + (lineBonus?.bonus || 0)

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <span className="text-white">Team:</span>
        <select
          value={selectedTeamId ?? ''}
          onChange={(e) => setSelectedTeamId(Number(e.target.value))}
          className="sn-field p-2 text-white"
        >
          {teams.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        {team?.image_url && (
          <img
            src={team.image_url}
            alt={team.name}
            className="w-8 h-8 rounded object-cover"
          />
        )}
      </div>

      {!team ? (
        <Empty message="No teams for this event" />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-1 space-y-6">
            <div className="sn-card p-6">
              {team.image_url && (
                <img
                  src={team.image_url}
                  alt={team.name}
                  className="w-24 h-24 rounded-lg object-cover mb-3 mx-auto"
                />
              )}
              <h2 className="sn-section-title text-center">
                {team.name} Stats
              </h2>
              <div className="space-y-2 text-lg mt-4">
                {levelState && (
                  <div className="flex justify-between">
                    <span>Level</span>
                    <span className="text-sn-cyan font-bold">
                      {levelsDone >= levelState.rows
                        ? `All ${levelState.rows} done ✓`
                        : `${levelsDone + 1} of ${levelState.rows}`}
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Total Points</span>
                  <span className="text-amber-400 font-bold">
                    {Math.round(totalPoints)}
                  </span>
                </div>
                {lineBonus && lineBonus.perLine > 0 && (
                  <div className="flex justify-between">
                    <span>Line Bonus</span>
                    <span className="text-slate-300">+{lineBonus.bonus}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Partial Points</span>
                  <span className="text-slate-400">
                    {Math.round(partialPoints)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Tiles Done</span>
                  <span>
                    {tilesDone} / {board.length}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Team EHB</span>
                  <span>{Math.round(teamEhbValue)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Members</span>
                  <span>{roster.length}</span>
                </div>
              </div>
            </div>

            <div className="sn-card p-6">
              <h2 className="sn-section-title mb-4 text-center">
                EHB Rankings
              </h2>
              <table className="sn-table w-full text-sm">
                <thead>
                  <tr className="text-left">
                    <th
                      className="px-2 py-2 cursor-pointer hover:text-white select-none"
                      onClick={() => toggleRankSort('name')}
                    >
                      Player
                      {rankSort.key === 'name'
                        ? rankSort.dir === 'asc' ? ' ▲' : ' ▼'
                        : ''}
                    </th>
                    <th
                      className="px-2 py-2 text-right cursor-pointer hover:text-white select-none"
                      onClick={() => toggleRankSort('val')}
                    >
                      EHB
                      {rankSort.key === 'val'
                        ? rankSort.dir === 'asc' ? ' ▲' : ' ▼'
                        : ''}
                    </th>
                    <th
                      className="px-2 py-2 text-right cursor-pointer hover:text-white select-none"
                      onClick={() => toggleRankSort('pts')}
                    >
                      Points
                      {rankSort.key === 'pts'
                        ? rankSort.dir === 'asc' ? ' ▲' : ' ▼'
                        : ''}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {ehbRankings.map((r) => (
                    <tr key={r.name} className="border-b border-sn-line-soft">
                      <td className="px-2 py-2">
                        <Link
                          to={`/player/${encodeURIComponent(r.name)}`}
                          className="text-sn-cyan hover:underline"
                        >
                          {r.name}
                        </Link>
                      </td>
                      <td className="px-2 py-2 text-right">{r.val.toFixed(2)}</td>
                      <td className="px-2 py-2 text-right text-amber-400">
                        {Math.round(r.pts)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="sn-card p-6">
              <h2 className="sn-section-title mb-4 text-center">
                Team Boss KC
              </h2>
              <div className="max-h-96 overflow-y-auto">
                <table className="sn-table w-full text-sm">
                  <thead>
                    <tr className="text-left">
                      <th className="px-2 py-2">Boss</th>
                      <th className="px-2 py-2 text-right">KC</th>
                    </tr>
                  </thead>
                  <tbody>
                    {teamBossKc.map((r) => (
                      <tr key={r.boss} className="border-b border-sn-line-soft">
                        <td className="px-2 py-2">{r.boss}</td>
                        <td className="px-2 py-2 text-right">{r.kc}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="lg:col-span-2 sn-card p-6">
            <h1 className="sn-page-title mb-6 text-center">
              Bingo Board
            </h1>
            {levelState ? (
              <div
                className="mx-auto space-y-5"
                style={{ maxWidth: Math.min(900, settings.cols * 140) }}
              >
                {levelRows(board, settings).map((row, level) => {
                  const status = levelStatus(levelState, selectedTeamId, level)
                  if (status === 'hidden') return <HiddenLevel key={level} level={level} row={row} />
                  return (
                    <div key={level}>
                      <LevelHeading
                        level={level}
                        status={status}
                        completedAt={
                          levelState.teams[selectedTeamId]?.completedAt?.[level]
                        }
                      />
                      <div
                        className="grid gap-2"
                        style={{
                          gridTemplateColumns: `repeat(${settings.cols}, minmax(0, 1fr))`,
                        }}
                      >
                        {row.map((tile, c) =>
                          tile ? (
                            <TeamTile
                              key={tile.tile_id ?? `${level}-${c}`}
                              tile={tile}
                              status={tileStatus(tile)}
                              pct={tilePct(tile)}
                              locked={status === 'locked'}
                              onClick={() => setSelectedTile(tile)}
                            />
                          ) : (
                            <div
                              key={`empty-${level}-${c}`}
                              className="aspect-square rounded-xl border border-dashed border-sn-line-strong"
                            />
                          ),
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <>
                <div
                  className="grid gap-2 mx-auto max-w-[700px]"
                  style={{
                    gridTemplateColumns: 'repeat(5, 1fr)',
                    gridTemplateRows: 'repeat(5, 1fr)',
                    aspectRatio: '1 / 1',
                  }}
                >
                  {board.map((tile, i) => (
                    <TeamTile
                      key={tile.tile_id ?? i}
                      tile={tile}
                      status={tileStatus(tile)}
                      pct={tilePct(tile)}
                      onClick={() => setSelectedTile(tile)}
                    />
                  ))}
                </div>
                {lineBonus && lineBonus.perLine > 0 && (
                  <div
                    className={`mt-4 mx-auto max-w-[700px] rounded-xl border px-4 py-3 text-center transition-colors ${
                      lineBonus.bonus > 0
                        ? 'border-sn-cyan/50 bg-sn-cyan/10 shadow-[0_0_24px_-10px_rgba(34,211,238,0.7)]'
                        : 'border-sn-line bg-sn-raised'
                    }`}
                  >
                    <span
                      className={`font-display font-semibold ${
                        lineBonus.bonus > 0 ? 'text-sn-ice' : 'text-slate-300'
                      }`}
                    >
                      Row/Column Bonus: +{lineBonus.bonus} pts
                    </span>
                    <span
                      className={`ml-2 font-mono text-xs ${
                        lineBonus.bonus > 0 ? 'text-slate-300' : 'text-slate-400'
                      }`}
                    >
                      ({lineBonus.lines} {lineBonus.lines === 1 ? 'line' : 'lines'} ×{' '}
                      {lineBonus.perLine})
                    </span>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {selectedTile && (
        <TileModal
          tile={selectedTile}
          teamName={team?.name}
          teamId={selectedTeamId}
          progress={tileProgress}
          teamDrops={teamDrops}
          tileItems={tileItems}
          levelState={levelState}
          onClose={closeTile}
        />
      )}
    </div>
  )
}
