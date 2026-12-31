import { useEffect, useMemo, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { useEvent } from '../context/EventContext.jsx'
import {
  getDrops,
  getTeamMembers,
  getRsnKc,
  getBossEhb,
  getBossItems,
  getBossMapping,
  getBoard,
  getTileItems,
} from '../api.js'
import { Loading, ErrorBox, Empty } from '../components/Status.jsx'
import {
  buildItemPointsMap,
  computeDropAllocation,
  normName,
  resolveEhbRate,
  splitList,
  titleCaseBoss,
} from '../lib/bingo.js'
import { NEW_LOOK, mainSite } from '../lib/site.js'
import { EMPTY_META, loadBoardMeta, useLevelGate } from '../lib/levels.js'

export default function Player() {
  const { playerName } = useParams()
  const { selectedEventId } = useEvent()

  const [drops, setDrops] = useState([])
  const [members, setMembers] = useState([])
  const [kc, setKc] = useState([])
  const [ehb, setEhb] = useState([])
  const [mapping, setMapping] = useState([])
  const [board, setBoard] = useState([])
  const [tileItems, setTileItems] = useState([])
  const [bossItems, setBossItems] = useState([])
  const [meta, setMeta] = useState(EMPTY_META)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [dropsSort, setDropsSort] = useState({ key: 'date', dir: 'desc' })
  const [bossSort, setBossSort] = useState({ key: 'kc', dir: 'desc' })

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    Promise.all([
      getDrops(selectedEventId),
      getTeamMembers(selectedEventId),
      getRsnKc(selectedEventId),
      getBossEhb(selectedEventId),
      getBossItems(selectedEventId),
      getBossMapping(),
      getBoard(selectedEventId),
      getTileItems(selectedEventId),
      loadBoardMeta(selectedEventId),
    ])
      .then(([d, m, k, e, bi, map, b, ti, bm]) => {
        if (!active) return
        setDrops(d)
        setMembers(m)
        setKc(k)
        setEhb(e)
        setMapping(map)
        setBossItems(bi)
        setBoard(b)
        setTileItems(ti)
        setMeta(bm)
      })
      .catch((err) => active && setError(err.message || String(err)))
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [selectedEventId])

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

  const name = playerName ? decodeURIComponent(playerName) : ''
  const norm = normName(name)

  // Resolve a display name (e.g. "aleksi") to the KC RSN ("a leksi") via the
  // team-members roster (displayName -> rsn/mainRSN/altRSN/alt2RSN).
  const nameToKcRsn = useMemo(() => {
    const kcRsns = new Set(kc.map((row) => normName(row.RSN)))
    const map = {}
    members.forEach((m) => {
      const variants = [m.rsn, m.mainRSN, m.altRSN, m.alt2RSN].filter(Boolean)
      const match = variants.find((v) => kcRsns.has(normName(v)))
      if (!match) return
      const canonical = normName(match)
      ;[m.displayName, ...variants].forEach((n) => {
        if (n) map[normName(n)] = canonical
      })
    })
    return map
  }, [members, kc])

  const kcRsn = useMemo(() => {
    if (kc.some((row) => normName(row.RSN) === norm)) return norm
    return nameToKcRsn[norm] || norm
  }, [kc, norm, nameToKcRsn])

  const playerNames = useMemo(
    () => Array.from(new Set([norm, kcRsn])),
    [norm, kcRsn],
  )

  const playerDrops = useMemo(() => {
    return gatedDrops.filter((d) => {
      const names = splitList(d.member_names).map(normName)
      if (names.length) {
        return names.some((n) => playerNames.includes(n))
      }
      // No credited members listed: fall back to the submitter.
      return playerNames.includes(normName(d.submitter))
    })
  }, [gatedDrops, playerNames])

  const kcRow = useMemo(
    () => kc.find((row) => normName(row.RSN) === kcRsn),
    [kc, kcRsn],
  )

  const bossColumns = useMemo(() => {
    const row = kc[0]
    return row ? Object.keys(row).filter((k) => k !== 'RSN') : []
  }, [kc])

  function ehbForColumn(col) {
    return resolveEhbRate(col, mapping, ehb)
  }

  // EHB = KC / rate (the rate is efficient kills per hour).
  const ehbFromKc = (kcVal, col) => {
    const rate = ehbForColumn(col)
    return rate > 0 ? (Number(kcVal) || 0) / rate : 0
  }

  // Tile point value per drop + the player's total tile points. Each drop's
  // points are split evenly across the credited participants, matching the
  // front-page "Top 5 Points" allocation.
  const dropTilePoints = useMemo(() => {
    let total = 0
    const map = {}
    playerDrops.forEach((d) => {
      const { perMember } = computeDropAllocation(
        d.notes,
        d.submitter,
        d.member_names,
        tileItems,
        board,
        itemPointsMap,
        d._allowed,
      )
      map[d.Id] = perMember
      total += perMember
    })
    return { map, total }
  }, [playerDrops, tileItems, board, itemPointsMap])

  const totalPoints = dropTilePoints.total

  const dropRows = useMemo(() => {
    return [...playerDrops]
      .map((d) => ({
        id: d.Id,
        date: d.reviewedDate ? new Date(d.reviewedDate).getTime() : 0,
        dateLabel: d.reviewedDate
          ? new Date(d.reviewedDate).toLocaleDateString()
          : '—',
        notes: d.notes,
        points: dropTilePoints.map[d.Id] ?? 0,
      }))
      .sort((a, b) => {
        const dir = dropsSort.dir === 'asc' ? 1 : -1
        const av = a[dropsSort.key]
        const bv = b[dropsSort.key]
        const cmp =
          typeof av === 'number' && typeof bv === 'number'
            ? av - bv
            : String(av ?? '').localeCompare(String(bv ?? ''))
        return cmp * dir
      })
  }, [playerDrops, dropTilePoints, dropsSort])

  function toggleDropsSort(key) {
    setDropsSort((s) =>
      s.key === key
        ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: 'desc' },
    )
  }

  const totalEhb = useMemo(() => {
    if (!kcRow) return 0
    return bossColumns.reduce(
      (s, c) => s + ehbFromKc(kcRow[c], c),
      0,
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kcRow, bossColumns, mapping, ehb])

  const bossRows = useMemo(() => {
    if (!kcRow) return []
    const rows = bossColumns
      .map((c) => ({
        boss: titleCaseBoss(c),
        kc: Number(kcRow[c]) || 0,
        ehb: ehbFromKc(kcRow[c], c),
      }))
      .filter((r) => r.kc > 0)
    const dir = bossSort.dir === 'asc' ? 1 : -1
    return rows.sort((a, b) => {
      const av = a[bossSort.key]
      const bv = b[bossSort.key]
      const cmp =
        typeof av === 'number' && typeof bv === 'number'
          ? av - bv
          : String(av ?? '').localeCompare(String(bv ?? ''))
      return cmp * dir
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kcRow, bossColumns, mapping, ehb, bossSort])

  function toggleBossSort(key) {
    setBossSort((s) =>
      s.key === key
        ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: 'desc' },
    )
  }

  if (loading) return <Loading />
  if (error) return <ErrorBox message={error} />

  return (
    <div className="space-y-8">
      <h1 className="sn-page-title text-center">
        {name}&apos;s Stats
      </h1>
      {NEW_LOOK && (
        <p className="text-center">
          <a href={mainSite(`player/${encodeURIComponent(name)}`)} className="text-sn-cyan font-semibold hover:underline">
            Open the full profile
          </a>
        </p>
      )}

      <div className="grid grid-cols-3 gap-4 sn-card p-4 text-center">
        <div>
          <div className="text-slate-400 text-sm uppercase">Total Points</div>
          <div className="text-2xl font-bold text-sn-cyan">
            {Math.round(totalPoints)}
          </div>
        </div>
        <div>
          <div className="text-slate-400 text-sm uppercase">Total Drops</div>
          <div className="text-2xl font-bold text-sn-cyan">
            {playerDrops.length}
          </div>
        </div>
        <div>
          <div className="text-slate-400 text-sm uppercase">Total EHB</div>
          <div className="text-2xl font-bold text-sn-cyan">
            {totalEhb.toFixed(2)}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div>
          <h2 className="sn-section-title mb-4">
            Submitted Drops
          </h2>
          {playerDrops.length === 0 ? (
            <Empty message="No drops submitted." />
          ) : (
            <div className="overflow-x-auto">
              <table className="sn-table w-full text-sm">
                <thead>
                  <tr className="text-left">
                    <th
                      className="px-4 py-3 cursor-pointer hover:text-white select-none"
                      onClick={() => toggleDropsSort('date')}
                    >
                      Date
                      {dropsSort.key === 'date'
                        ? dropsSort.dir === 'asc' ? ' ▲' : ' ▼'
                        : ''}
                    </th>
                    <th
                      className="px-4 py-3 cursor-pointer hover:text-white select-none"
                      onClick={() => toggleDropsSort('id')}
                    >
                      Drop ID
                      {dropsSort.key === 'id'
                        ? dropsSort.dir === 'asc' ? ' ▲' : ' ▼'
                        : ''}
                    </th>
                    <th
                      className="px-4 py-3 cursor-pointer hover:text-white select-none"
                      onClick={() => toggleDropsSort('notes')}
                    >
                      Drop
                      {dropsSort.key === 'notes'
                        ? dropsSort.dir === 'asc' ? ' ▲' : ' ▼'
                        : ''}
                    </th>
                    <th
                      className="px-4 py-3 text-right cursor-pointer hover:text-white select-none"
                      onClick={() => toggleDropsSort('points')}
                    >
                      Points
                      {dropsSort.key === 'points'
                        ? dropsSort.dir === 'asc' ? ' ▲' : ' ▼'
                        : ''}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {dropRows.map((r) => (
                    <tr
                      key={r.id}
                      className="hover:bg-sn-hover"
                    >
                      <td className="px-4 py-3">{r.dateLabel}</td>
                      <td className="px-4 py-3">{r.id}</td>
                      <td className="px-4 py-3">{r.notes}</td>
                      <td className="px-4 py-3 text-right text-amber-400">
                        {Number(r.points.toFixed(2))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div>
          <h2 className="sn-section-title mb-4">
            Boss Kills &amp; EHB
          </h2>
          {bossRows.length === 0 ? (
            <Empty message="No boss KC found." />
          ) : (
            <div className="overflow-x-auto">
              <table className="sn-table w-full text-sm">
                <thead>
                  <tr className="text-left">
                    <th
                      className="px-4 py-3 cursor-pointer hover:text-white select-none"
                      onClick={() => toggleBossSort('boss')}
                    >
                      Boss
                      {bossSort.key === 'boss'
                        ? bossSort.dir === 'asc' ? ' ▲' : ' ▼'
                        : ''}
                    </th>
                    <th
                      className="px-4 py-3 text-right cursor-pointer hover:text-white select-none"
                      onClick={() => toggleBossSort('kc')}
                    >
                      KC
                      {bossSort.key === 'kc'
                        ? bossSort.dir === 'asc' ? ' ▲' : ' ▼'
                        : ''}
                    </th>
                    <th
                      className="px-4 py-3 text-right cursor-pointer hover:text-white select-none"
                      onClick={() => toggleBossSort('ehb')}
                    >
                      EHB
                      {bossSort.key === 'ehb'
                        ? bossSort.dir === 'asc' ? ' ▲' : ' ▼'
                        : ''}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {bossRows.map((r) => (
                    <tr
                      key={r.boss}
                      className="hover:bg-sn-hover"
                    >
                      <td className="px-4 py-3">{r.boss}</td>
                      <td className="px-4 py-3 text-right">{r.kc}</td>
                      <td className="px-4 py-3 text-right">
                        {r.ehb.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <div className="text-sm text-sn-muted">
        <Link to="/stats" className="text-sn-cyan hover:underline">
          ← Back to Stats
        </Link>
      </div>
    </div>
  )
}
