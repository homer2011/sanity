import { useEffect, useMemo, useState } from 'react'
import { useEvent } from '../context/EventContext.jsx'
import {
  BOARD_LOGIN_URL,
  getBoard,
  getMyCodeword,
  getTileItems,
  getTeams,
  getTeamMembers,
  getDrops,
  getBossItems,
} from '../api.js'
import { Loading, ErrorBox, Empty } from '../components/Status.jsx'
import { HiddenLevel, LevelHeading } from '../components/Levels.jsx'
import { buildItemPointsMap } from '../lib/bingo.js'
import {
  EMPTY_META,
  levelRows,
  loadBoardMeta,
  tileLabel,
  tileLevel,
  tileSlot,
  useLevelGate,
} from '../lib/levels.js'

const NO_LEVEL_DATA = { teams: [], members: [], drops: [], bossItems: [] }

const TYPE_STYLES = {
  Unique: 'text-sn-cyan border-sn-cyan/40',
  KC: 'text-purple-400 border-purple-400/40',
  Points: 'text-emerald-400 border-emerald-400/40',
  Set: 'text-sn-cyan border-sn-cyan/40',
}

function splitTask(subText) {
  const idx = (subText || '').indexOf(' - ')
  if (idx === -1) return { taskName: subText || '', description: '' }
  return {
    taskName: subText.slice(0, idx),
    description: subText.slice(idx + 3),
  }
}

function TileFace({ tile, onClick }) {
  const { taskName } = splitTask(tile.sub_text)
  const bossName = tile.text
  return (
    <button
      onClick={onClick}
      className="sn-tile relative rounded-xl border overflow-hidden aspect-square w-full"
    >
      {tile.image_url ? (
        <img
          src={tile.image_url}
          alt={bossName}
          className="absolute inset-0 w-full h-full object-cover brightness-[0.7]"
        />
      ) : null}
      <div className="relative z-10 flex flex-col justify-between h-full p-2 bg-black/40">
        <span className="text-xs text-sn-cyan break-words leading-tight">
          {bossName}
        </span>
        <span
          className={`text-white break-words ${
            taskName.length > 20 ? 'text-[10px] leading-tight' : 'text-sm'
          }`}
          style={{ textShadow: '1px 1px 4px rgba(0,0,0,0.9)' }}
        >
          {taskName}
        </span>
        <span className="text-xs font-bold text-amber-400">{tile.points} pts</span>
      </div>
    </button>
  )
}

function BoardGrid({ tiles, onTileClick }) {
  return (
    <div
      className="grid gap-2 mx-auto max-w-[700px]"
      style={{
        gridTemplateColumns: 'repeat(5, 1fr)',
        gridTemplateRows: 'repeat(5, 1fr)',
        aspectRatio: '1 / 1',
      }}
    >
      {tiles.map((tile, i) => (
        <TileFace
          key={tile.tile_id ?? i}
          tile={tile}
          onClick={() => onTileClick(tile, i)}
        />
      ))}
    </div>
  )
}

// Levels board: revealed levels with their tiles, hidden ones as placeholders.
function LevelsBoard({ tiles, settings, state, teams, onTileClick }) {
  const rows = levelRows(tiles, settings)
  return (
    <div
      className="mx-auto space-y-5"
      style={{ maxWidth: Math.min(900, settings.cols * 140) }}
    >
      {rows.map((row, level) => {
        if (level >= state.revealed) return <HiddenLevel key={level} level={level} />
        const finishers = teams.filter((t) => (state.teams[t.id]?.completed ?? 0) > level)
        return (
          <div key={level}>
            <LevelHeading level={level} status="open">
              {finishers.length > 0 && (
                <span className="text-xs text-slate-400">
                  Completed by{' '}
                  <span className="text-sn-cyan">
                    {finishers.map((t) => t.name).join(', ')}
                  </span>
                </span>
              )}
            </LevelHeading>
            <div
              className="grid gap-2"
              style={{ gridTemplateColumns: `repeat(${settings.cols}, minmax(0, 1fr))` }}
            >
              {row.map((tile, c) =>
                tile ? (
                  <TileFace
                    key={tile.tile_id ?? `${level}-${c}`}
                    tile={tile}
                    onClick={() => onTileClick(tile)}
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
  )
}

// The code word of the level your team is on. Only the server knows it, and it only
// tells it to somebody who is logged in and in a team.
function CodeWord({ eventId }) {
  const [mine, setMine] = useState(null)
  useEffect(() => {
    let active = true
    const load = () =>
      getMyCodeword(eventId)
        .then((m) => active && setMine(m))
        .catch(() => {})
    setMine(null)
    if (!eventId) return undefined
    load()
    const timer = setInterval(load, 60 * 1000) // the team can reach the next level meanwhile
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [eventId])

  if (!mine?.used) return null
  return (
    <div className="sn-card p-4 flex items-center justify-center gap-3 flex-wrap text-sm text-slate-300">
      {!mine.authenticated ? (
        <>
          Log in to see your team&apos;s code word.
          <a href={BOARD_LOGIN_URL} className="px-3 py-2 sn-btn text-sm">
            Log in with Discord
          </a>
        </>
      ) : !mine.team ? (
        'You are not in a team of this bingo, so there is no code word for you.'
      ) : mine.codeword ? (
        <>
          Code word of {mine.team} for Level {mine.level}:
          <b className="text-lg text-sn-cyan select-all">{mine.codeword}</b>
        </>
      ) : (
        `There is no code word for Level ${mine.level} yet.`
      )}
    </div>
  )
}

export default function Board() {
  const { selectedEventId } = useEvent()
  const [tiles, setTiles] = useState([])
  const [tileItems, setTileItems] = useState([])
  const [meta, setMeta] = useState(EMPTY_META)
  const [levelData, setLevelData] = useState(NO_LEVEL_DATA)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [selected, setSelected] = useState(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    Promise.all([
      getBoard(selectedEventId),
      getTileItems(selectedEventId),
      loadBoardMeta(selectedEventId),
    ])
      .then(async ([b, ti, m]) => {
        // Which levels are revealed depends on the teams' drops.
        const [teams, members, drops, bossItems] = m.settings.isLevels
          ? await Promise.all([
              getTeams(selectedEventId),
              getTeamMembers(selectedEventId),
              getDrops(selectedEventId),
              getBossItems(selectedEventId),
            ])
          : [[], [], [], []]
        if (!active) return
        setTiles(b)
        setTileItems(ti)
        setMeta(m)
        setLevelData({ teams, members, drops, bossItems })
      })
      .catch((e) => active && setError(e.message || String(e)))
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [selectedEventId])

  const itemPointsMap = useMemo(
    () => buildItemPointsMap(levelData.bossItems),
    [levelData.bossItems],
  )
  const { state } = useLevelGate({
    meta,
    board: tiles,
    drops: levelData.drops,
    members: levelData.members,
    tileItems,
    itemPointsMap,
  })
  const settings = meta.settings

  const itemsByTile = useMemo(() => {
    const map = {}
    tileItems.forEach((ti) => {
      if (!map[ti.tileId]) map[ti.tileId] = []
      map[ti.tileId].push(ti.dropName)
    })
    return map
  }, [tileItems])

  // What everyone may see: the whole Normal board, or the revealed levels.
  const visibleTiles = useMemo(() => {
    const list = tiles.map((tile, index) => ({ tile, index }))
    if (!state) return list
    return list
      .filter(({ tile, index }) => tileLevel(tile, index, settings) < state.revealed)
      .sort((a, b) => tileSlot(a.tile, a.index) - tileSlot(b.tile, b.index))
  }, [tiles, state, settings])

  if (loading) return <Loading />
  if (error) return <ErrorBox message={error} />

  return (
    <div className="space-y-8">
      <div className="flex justify-between items-center mb-4 flex-wrap gap-2">
        <h1 className="sn-page-title">Bingo Board</h1>
        {state && (
          <span className="text-sm text-slate-400">
            Levels bingo · {state.revealed} of {state.rows} levels revealed
          </span>
        )}
      </div>

      <CodeWord eventId={selectedEventId} />

      <div className="sn-card p-6">
        {state && tiles.length > 0 && (
          <p className="text-sm text-slate-400 text-center mb-5 max-w-2xl mx-auto">
            The next level is revealed when any team completes every tile of the
            level before it. A team only scores on a level after completing the
            one before it.
          </p>
        )}
        {tiles.length === 0 ? (
          <Empty message="No tiles on this board" />
        ) : state ? (
          <LevelsBoard
            tiles={tiles}
            settings={settings}
            state={state}
            teams={levelData.teams}
            onTileClick={(t) => setSelected(t)}
          />
        ) : (
          <BoardGrid tiles={tiles} onTileClick={(t) => setSelected(t)} />
        )}
      </div>

      {visibleTiles.some(({ tile }) => tile.text || tile.sub_text) && (
        <div className="sn-card p-6">
          <h2 className="sn-section-title mb-4 text-center">
            Tile Details
          </h2>
          <div className="overflow-x-auto">
            <table className="sn-table w-full text-sm">
              <thead>
                <tr className="text-left">
                  <th className="px-4 py-3">#</th>
                  <th className="px-4 py-3">Tile</th>
                  <th className="px-4 py-3">Description</th>
                  <th className="px-4 py-3 text-right">Points</th>
                </tr>
              </thead>
              <tbody>
                {visibleTiles.map(({ tile: t, index }) => (
                  <tr
                    key={t.tile_id ?? index}
                    className="hover:bg-sn-hover align-top"
                  >
                    <td className="px-4 py-3 text-sn-cyan font-bold whitespace-nowrap">
                      {tileLabel(t, index, settings)}
                    </td>
                    <td className="px-4 py-3">{t.text}</td>
                    <td className="px-4 py-3 text-sn-muted">{t.sub_text}</td>
                    <td className="px-4 py-3 text-right text-amber-400 font-bold">
                      {t.points}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {selected && (
        <div
          className="fixed inset-0 bg-black/70 backdrop-blur-sm flex justify-center items-center z-50 p-4"
          onClick={() => setSelected(null)}
        >
          <div
            className="sn-card sn-modal p-8 w-full max-w-2xl max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <h2 className="sn-section-title">
                  Tile: {selected.text}
                </h2>
                <p className="text-slate-400 text-sm mt-1">{selected.sub_text}</p>
              </div>
              <button
                onClick={() => setSelected(null)}
                className="text-slate-400 hover:text-white text-2xl leading-none"
              >
                ×
              </button>
            </div>

            <div className="sn-subcard grid grid-cols-3 gap-4 my-6 p-4 text-center">
              <div>
                <div className="sn-label mb-1">Type</div>
                <div className="font-bold">{selected.tileType}</div>
              </div>
              <div>
                <div className="sn-label mb-1">Requirement</div>
                <div className="font-bold">{selected.dropOrPointReq}</div>
              </div>
              <div>
                <div className="sn-label mb-1">Points</div>
                <div className="font-bold text-amber-400">{selected.points}</div>
              </div>
            </div>

            <h3 className="sn-card-title mb-3">
              Associated Items
            </h3>
            {(itemsByTile[selected.tile_id] ?? []).length === 0 ? (
              <p className="text-slate-400 text-sm">
                No items listed for this tile.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {itemsByTile[selected.tile_id].map((item, i) => (
                  <span
                    key={`${item}-${i}`}
                    className="bg-sn-inset px-3 py-1.5 rounded-full text-sm border border-sn-line text-slate-200"
                  >
                    {item}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
