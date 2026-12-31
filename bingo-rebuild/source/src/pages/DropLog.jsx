import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useEvent } from '../context/EventContext.jsx'
import {
  getDrops,
  getTileItems,
  getBoard,
  getTeamMembers,
  getTeams,
  getBossItems,
} from '../api.js'
import { Loading, ErrorBox, Empty } from '../components/Status.jsx'
import {
  buildItemPointsMap,
  computeDropTiles,
  computeDropAllocation,
  splitList,
  normName,
  proofLink,
} from '../lib/bingo.js'
import { EMPTY_META, loadBoardMeta, tileLabel, useLevelGate } from '../lib/levels.js'

function formatDate(value) {
  if (!value) return 'N/A'
  const d = new Date(value)
  return isNaN(d) ? 'N/A' : d.toLocaleDateString()
}

export default function DropLog() {
  const { selectedEventId } = useEvent()
  const [drops, setDrops] = useState([])
  const [tileItems, setTileItems] = useState([])
  const [board, setBoard] = useState([])
  const [members, setMembers] = useState([])
  const [teams, setTeams] = useState([])
  const [bossItems, setBossItems] = useState([])
  const [meta, setMeta] = useState(EMPTY_META)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [query, setQuery] = useState('')
  const [sortKey, setSortKey] = useState('Id')
  const [sortDir, setSortDir] = useState('desc')

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    Promise.all([
      getDrops(selectedEventId),
      getTileItems(selectedEventId),
      getBoard(selectedEventId),
      getTeamMembers(selectedEventId),
      getTeams(selectedEventId),
      getBossItems(selectedEventId),
      loadBoardMeta(selectedEventId),
    ])
      .then(([d, ti, b, m, t, bi, bm]) => {
        if (!active) return
        setDrops(d)
        setTileItems(ti)
        setBoard(b)
        setMembers(m)
        setTeams(t)
        setBossItems(bi)
        setMeta(bm)
      })
      .catch((e) => active && setError(e.message || String(e)))
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [selectedEventId])

  const itemPointsMap = useMemo(() => buildItemPointsMap(bossItems), [bossItems])

  // Levels boards: which tiles each drop counts for (Normal: drops unchanged).
  // nameToTeam maps displayName and every RSN variant to a team id.
  const {
    state: levelState,
    drops: gatedDrops,
    nameToTeam,
  } = useLevelGate({ meta, board, drops, members, tileItems, itemPointsMap })
  const settings = meta.settings

  const teamById = useMemo(() => {
    const map = {}
    teams.forEach((t) => (map[t.id] = t))
    return map
  }, [teams])

  // Tile number: board order (1-25) on Normal boards, "L2-3" on Levels boards.
  const labelById = useMemo(() => {
    const map = {}
    board.forEach((t, i) => {
      map[t.tile_id ?? t.id] = tileLabel(t, i, settings)
    })
    return map
  }, [board, settings])

  const enriched = useMemo(() => {
    return gatedDrops.map((d) => {
      const teamId = nameToTeam[normName(d.submitter)]
      const team = teamId ? teamById[teamId] : null
      const { tileIds, tileNames } = computeDropTiles(
        d.notes,
        tileItems,
        board,
        itemPointsMap,
      )
      const { members: credMembers, tilePoints, perMember } =
        computeDropAllocation(
          d.notes,
          d.submitter,
          d.member_names,
          tileItems,
          board,
          itemPointsMap,
          d._allowed,
        )
      // Levels boards: tiles on levels nobody has reached yet stay secret, and
      // each tile says whether this drop counted for it.
      const info = levelState?.dropInfo[d.Id]
      const tiles = tileIds
        .map((id, k) => ({ id, name: tileNames[k], label: labelById[id] }))
        .filter(
          (t) =>
            !levelState ||
            (levelState.levelOf[t.id] != null &&
              levelState.levelOf[t.id] < levelState.revealed),
        )
        // Not another tile of the same boss, that this drop wasn't for
        .filter(
          (t) =>
            !info ||
            [info.counted, info.waiting, info.notCounted, info.already].some((s) => s.has(t.id)),
        )
        .map((t) => ({
          ...t,
          status:
            !info || info.counted.has(t.id)
              ? 'counted'
              : info.waiting.has(t.id)
                ? 'waiting'
                : info.already.has(t.id)
                  ? 'already'
                  : 'notCounted',
        }))
      return {
        ...d,
        _teamName: team ? team.name : null,
        _teamId: team ? team.id : null,
        _teamImage: team ? team.image_url : null,
        _points: d.value,
        _tilePoints: tilePoints,
        _perMember: perMember,
        _members: splitList(d.member_names),
        _tileIds: tiles.map((t) => t.id),
        _tiles: tiles,
        _credMembers: credMembers,
      }
    })
  }, [gatedDrops, tileItems, board, itemPointsMap, nameToTeam, teamById, labelById, levelState])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return enriched
    return enriched.filter((d) =>
      [d.notes, d.submitter, d.member_names, d._teamName]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q),
    )
  }, [enriched, query])

  const sorted = useMemo(() => {
    const copy = [...filtered]
    copy.sort((a, b) => {
      const av = a[sortKey] ?? ''
      const bv = b[sortKey] ?? ''
      let cmp = 0
      if (typeof av === 'number' && typeof bv === 'number') cmp = av - bv
      else cmp = String(av).localeCompare(String(bv), undefined, { numeric: true })
      return sortDir === 'asc' ? cmp : -cmp
    })
    return copy
  }, [filtered, sortKey, sortDir])

  function toggleSort(key) {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortKey(key)
      setSortDir('desc')
    }
  }

  if (loading) return <Loading />
  if (error) return <ErrorBox message={error} />

  return (
    <div className="space-y-6">
      <h1 className="sn-page-title">Drop Log</h1>

      <input
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search..."
        className="w-full p-2 sn-field"
      />

      <div className="overflow-x-auto">
        <table className="sn-table min-w-full text-slate-200 text-sm">
          <thead>
            <tr>
              {[
                ['Id', 'ID'],
                ['reviewedDate', 'Date'],
                ['submitter', 'Submitter'],
                ['_teamName', 'Team'],
                ['notes', 'Drop'],
                ['_points', 'Pts'],
                ['_tilePoints', 'Tile Pts'],
                ['_members', 'Members'],
                ['_tileIds', 'Tile'],
              ].map(([key, label]) => (
                <th
                  key={key}
                  onClick={() => toggleSort(key)}
                  className="px-4 py-3 text-left whitespace-nowrap cursor-pointer hover:text-white select-none"
                >
                  {label}
                  {sortKey === key ? (sortDir === 'asc' ? ' ▲' : ' ▼') : ''}
                </th>
              ))}
              <th className="px-4 py-3 text-left">
                Image
              </th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((d) => (
              <tr key={d.Id} className="hover:bg-white/5 transition-colors">
                <td className="px-4 py-3">{d.Id}</td>
                <td className="px-4 py-3">{formatDate(d.reviewedDate)}</td>
                <td className="px-4 py-3">
                  {d.submitter ? (
                    <Link
                      to={`/player/${encodeURIComponent(d.submitter)}`}
                      className="text-sn-cyan hover:underline"
                    >
                      {d.submitter}
                    </Link>
                  ) : (
                    '—'
                  )}
                </td>
                <td className="px-4 py-3">
                  {d._teamId ? (
                    <Link
                      to={`/teams/${d._teamId}`}
                      className="flex items-center gap-2 whitespace-nowrap text-sn-cyan hover:underline"
                    >
                      {d._teamImage ? (
                        <img
                          src={d._teamImage}
                          alt={d._teamName}
                          className="w-6 h-6 rounded object-cover"
                        />
                      ) : null}
                      {d._teamName}
                    </Link>
                  ) : (
                    <span
                      className="text-rose-400 font-bold whitespace-nowrap"
                      title="Submitter not in any team"
                    >
                      ⚠ No team
                    </span>
                  )}
                </td>
                <td className="px-4 py-3">{d.notes}</td>
                <td
                  className={`px-4 py-3 ${
                    (d._points ?? 0) > 0
                      ? 'text-amber-400 font-bold'
                      : ''
                  }`}
                >
                  {(d._points ?? 0) > 0 ? d._points : '-'}
                </td>
                <td
                  className="px-4 py-3 text-sn-cyan font-bold"
                  title={`${d._perMember.toFixed(2)} pts each`}
                >
                  {(d._tilePoints ?? 0) > 0
                    ? d._tilePoints.toFixed(2)
                    : '-'}
                </td>
                <td className="px-4 py-3">
                  <span
                    className="inline-block max-w-[140px] truncate text-xs text-slate-400"
                    title={d._members.join(', ')}
                  >
                    {d._members.length ? d._members.join(', ') : '—'}
                  </span>
                </td>
                <td className="px-4 py-3">
                  {d._tiles.length ? (
                    <span
                      className="font-mono whitespace-nowrap"
                      title={d._tiles
                        .map((t) =>
                          settings.isLevels
                            ? `${t.label} ${t.name}${
                                t.status === 'notCounted'
                                  ? ' (not counted: the team had not unlocked this level yet)'
                                  : t.status === 'waiting'
                                    ? ' (approved: counts once the team unlocks this level)'
                                    : t.status === 'already'
                                      ? ' (not counted: the team already had this item)'
                                      : ''
                              }`
                            : t.name,
                        )
                        .join(', ')}
                    >
                      {d._tiles.map((t, k) => (
                        <span key={t.id}>
                          {k > 0 && ','}
                          <span
                            className={
                              t.status === 'counted'
                                ? 'text-amber-400'
                                : t.status === 'waiting'
                                  ? 'text-sn-cyan'
                                  : 'text-slate-500 line-through'
                            }
                          >
                            {t.label}
                          </span>
                        </span>
                      ))}
                    </span>
                  ) : settings.isLevels ? (
                    <span className="text-slate-500">—</span>
                  ) : (
                    <span
                      className="text-rose-400 font-bold"
                      title="Drop doesn't match any tile items"
                    >
                      ⚠ No tile
                    </span>
                  )}
                </td>
                <td className="px-4 py-3">
                  {proofLink(d) ? (
                    <a
                      href={proofLink(d)}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sn-cyan hover:underline"
                    >
                      View
                    </a>
                  ) : (
                    '-'
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {sorted.length === 0 && (
          <div className="text-center py-8 text-slate-400">
            <Empty message="No drops found." />
          </div>
        )}
      </div>
    </div>
  )
}
