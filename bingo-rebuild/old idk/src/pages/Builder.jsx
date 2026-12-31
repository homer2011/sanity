import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useEvent } from '../context/EventContext.jsx'
import {
  LOGIN_URL,
  LOGOUT_URL,
  getBuilderAccess,
  getBoard,
  getTileItems,
  addLevelOverride,
  removeLevelOverride,
  getBoardDetails,
  getBoardSettings,
  getBossItems,
  getBossEhb,
  getBossImages,
  getDropNames,
  getBossMapping,
  getBossNames,
  getRsnKc,
  getRules,
  getTeamIcons,
  getTeams,
  getTeamMembers,
  getUsersList,
  getDrops,
  womTroubleshoot,
  createEvent,
  updateEvent,
  fetchKc,
  updateBoard,
  copyBoard,
  getCodewords,
  updateBossImage,
  deleteBossImage,
  addTeam,
  deleteTeam,
  updateTeam,
  importTeams,
  addTeamMember,
  removeTeamMember,
  updateMemberRsn,
  uploadTeamImage,
  massUpdateItems,
  massUpdateEhb,
  massUpdateDropNames,
  syncDropNames,
  saveBossMapping,
  saveBossNames,
  saveRules,
  removeBingoFlag,
} from '../api.js'
import { Loading, ErrorBox } from '../components/Status.jsx'
import RulesText from '../components/RulesText.jsx'
import ItemPicker from '../components/ItemPicker.jsx'
import TeamIcon from '../components/TeamIconPicker.jsx'
import WomCompetition from '../components/WomCompetition.jsx'
import RsnSelect from '../components/RsnSelect.jsx'
import { buildItemPointsMap, buildNameToTeam, findUnlinked, formatDate } from '../lib/bingo.js'
import { teamColour } from '../lib/teamIcons.js'
import { bossKey, bossName as oneName, namesToText, setBossNames, textToNames, uniqueBosses } from '../lib/bossNames.js'
import {
  MAX_LEVELS,
  MAX_TILES_PER_LEVEL,
  computeLevelState,
  dropTime,
  formatShortTime,
  loadBoardMeta,
  normalizeBoardSettings,
  tileLabel,
  tileSlot,
} from '../lib/levels.js'

const TILE_TYPE_LABELS = {
  Unique: 'Unique Item Count',
  KC: 'Kill Count',
  Points: 'Raid/Item Points',
  Set: 'Different Items (each counts once)',
}

function splitCombined(combined) {
  if (!combined) return { taskName: '', description: '' }
  const idx = combined.indexOf(' - ')
  if (idx === -1) return { taskName: combined, description: '' }
  return { taskName: combined.slice(0, idx), description: combined.slice(idx + 3) }
}

function emptyTile() {
  return {
    bossName: 'custom',
    customBossName: '',
    taskName: '',
    description: '',
    tileType: 'Unique',
    requirement: 1,
    points: 0,
    items: '',
  }
}

function Modal({ title, onClose, wide = false, children }) {
  return (
    <div
      className="fixed inset-0 bg-black/70 backdrop-blur-sm flex justify-center items-center z-50 p-4"
      onClick={onClose}
    >
      <div
        className={`sn-card sn-modal p-8 w-full ${wide ? 'max-w-2xl' : 'max-w-md'} max-h-[85vh] overflow-y-auto`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between mb-4">
          <h2 className="sn-section-title">{title}</h2>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white text-2xl leading-none"
          >
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

function field(label, children) {
  return (
    <label className="block text-sm font-medium text-slate-300 mb-1">
      {label}
      {children}
    </label>
  )
}

const inputCls =
  'mt-1 w-full p-2 sn-field text-white text-sm focus:outline-none focus:ring-2 focus:ring-sn-cyan/50'

export default function Builder() {
  const { selectedEventId, events, refreshEvents } = useEvent()
  const [access, setAccess] = useState(null)
  const [accessError, setAccessError] = useState('')
  const [tab, setTab] = useState('board')

  useEffect(() => {
    getBuilderAccess()
      .then(setAccess)
      .catch((err) => setAccessError(err.message))
  }, [])

  if (accessError) return <ErrorBox message={accessError} />
  if (!access) return <Loading />

  if (!access.allowed) {
    return (
      <div className="max-w-sm mx-auto mt-20 sn-card p-8">
        <h2 className="sn-section-title mb-4">Builder</h2>
        {access.authenticated ? (
          <>
            <p className="text-slate-300">
              You are logged in as {access.name}, but you need the council or
              bingo-admin role in Discord to use the builder.
            </p>
            <a href={LOGOUT_URL} className="inline-block mt-6 text-sm text-slate-400 hover:text-white">
              Log out
            </a>
          </>
        ) : (
          <>
            <p className="text-slate-300">For council and bingo admins.</p>
            <a href={LOGIN_URL} className="w-full sn-btn font-bold py-3 mt-6">
              Log in with Discord
            </a>
          </>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="sn-page-title">Builder</h1>
        <p className="text-sm text-slate-400">
          {access.name}
          <a href={LOGOUT_URL} className="ml-4 hover:text-white">
            Log out
          </a>
        </p>
      </div>

      <div className="flex gap-2 border-b border-sn-line pb-2 flex-wrap">
        {[
          ['board', 'Board'],
          ['teams', 'Teams'],
          ['items', 'Items & EHB'],
          ['drops', 'Drop Bingo'],
          ['rules', 'Rules'],
          ['wom', 'WOM'],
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
      </div>

      {tab === 'board' && <BoardTab selectedEventId={selectedEventId} events={events} refreshEvents={refreshEvents} />}
      {tab === 'teams' && <TeamsTab selectedEventId={selectedEventId} />}
      {tab === 'items' && <ItemsTab selectedEventId={selectedEventId} />}
      {tab === 'drops' && <DropsTab selectedEventId={selectedEventId} />}
      {tab === 'rules' && <RulesTab key={selectedEventId} selectedEventId={selectedEventId} events={events} />}
      {tab === 'wom' && <WomTab selectedEventId={selectedEventId} refreshEvents={refreshEvents} />}
    </div>
  )
}

function Banner({ type, text }) {
  if (!text) return null
  return (
    <div
      className={`p-4 rounded-md ${
        type === 'error'
          ? 'border border-rose-400/30 bg-rose-500/10 text-rose-200'
          : type === 'warning'
            ? 'border border-amber-400/30 bg-amber-500/10 text-amber-200'
            : 'border border-emerald-400/30 bg-emerald-500/10 text-emerald-200'
      }`}
    >
      {text}
    </div>
  )
}

// ---------- BOARD TAB ----------
const NORMAL_LAYOUT = { type: 'normal', rows: 5, cols: 5 }

function toBuilderTile(t) {
  return {
    bossName: oneName(t.task_name) || 'custom',
    customBossName: oneName(t.task_name),
    ...splitCombined(t.description),
    tileType: t.tileType ?? 'Unique',
    requirement: t.dropOrPointReq ?? 1,
    points: t.points ?? 0,
    items: (t.items ?? []).join(', '),
  }
}

// Move the tiles to a new grid size, keeping each at the same row/column.
function resizeSlots(slots, from, to) {
  const out = Array.from({ length: to.rows * to.cols }, () => null)
  for (let r = 0; r < Math.min(from.rows, to.rows); r++) {
    for (let c = 0; c < Math.min(from.cols, to.cols); c++) {
      out[r * to.cols + c] = slots[r * from.cols + c] ?? null
    }
  }
  return out
}

// Filled tiles that would fall outside the new grid size.
function tilesLostByResize(slots, from, to) {
  return slots.filter(
    (t, i) =>
      t?.taskName?.trim() &&
      (Math.floor(i / from.cols) >= to.rows || i % from.cols >= to.cols),
  ).length
}

function BoardTab({ selectedEventId, events, refreshEvents }) {
  const [eventId, setEventId] = useState(selectedEventId)
  // Grid slots, row by row (null = empty). Normal: 5x5. Levels: rows x cols.
  const [tiles, setTiles] = useState([])
  const [layout, setLayout] = useState(NORMAL_LAYOUT)
  const [bonus, setBonus] = useState(0)
  // Levels: code word per level. null = not loaded, then saving leaves them alone.
  const [codewords, setCodewords] = useState(null)
  const [incomplete, setIncomplete] = useState(false)
  const [bossList, setBossList] = useState([])
  const [bossImages, setBossImages] = useState([])
  const [bossItems, setBossItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  const [editingTile, setEditingTile] = useState(null) // { tile, index }
  const [showNewEvent, setShowNewEvent] = useState(false)
  const [showEditEvent, setShowEditEvent] = useState(false)
  const [showCopy, setShowCopy] = useState(false)

  async function load(eventId) {
    setLoading(true)
    setErr('')
    try {
      const [details, words, rawSettings, images, ehb, items] = await Promise.all([
        getBoardDetails(eventId),
        getCodewords(eventId).catch(() => null),
        getBoardSettings(eventId),
        getBossImages(),
        getBossEhb(eventId),
        getBossItems(eventId),
      ])
      // The server hides levels from visitors. Saving a board without them would delete them.
      const hidden = details.some((t) => t.hidden)
      setIncomplete(hidden)
      if (hidden) {
        setErr('The server did not send the hidden levels, so this board can not be saved now. Reload the page or log in again.')
      }
      setCodewords(words && Array.from({ length: MAX_LEVELS }, (_, i) => words[i + 1] ?? ''))
      // The tiles first: a name we don't know is listed the way it is on the board
      setBossList(
        uniqueBosses([
          ...details.map((t) => t.task_name),
          ...items.map((i) => i.bossName),
          ...images.map((i) => i.bossName),
          ...ehb.map((e) => e.boss),
        ]),
      )
      setBossImages(images)
      setBossItems(items)
      const settings = normalizeBoardSettings(rawSettings)
      const nextLayout = { type: settings.type, rows: settings.rows, cols: settings.cols }
      setLayout(nextLayout)
      setBonus(settings.bonusPoints)
      // Levels boards put every tile back on its saved slot (its level);
      // Normal boards are laid out in order, as before.
      const slots = Array.from({ length: nextLayout.rows * nextLayout.cols }, () => null)
      details.forEach((t, i) => {
        const slot = settings.isLevels ? tileSlot(t, i) : i
        if (slot >= 0 && slot < slots.length && !slots[slot]) slots[slot] = toBuilderTile(t)
      })
      setTiles(slots)
    } catch (e) {
      setErr(e.message || String(e))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    setEventId(selectedEventId)
    if (selectedEventId) load(selectedEventId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedEventId])

  function saveTile(tile) {
    setTiles((prev) => {
      const copy = [...prev]
      copy[tile.index] = tile.data
      return copy
    })
    setEditingTile(null)
  }

  // Switch type or size. Tiles keep their row/column; any that no longer fit
  // are dropped after a confirmation.
  function changeLayout(next) {
    const lost = tilesLostByResize(tiles, layout, next)
    if (
      lost > 0 &&
      !window.confirm(
        `${lost} tile${lost === 1 ? '' : 's'} won't fit in the new size and will be removed from the board. Continue?`,
      )
    ) {
      return
    }
    setTiles((prev) => resizeSlots(prev, layout, next))
    setLayout(next)
  }

  async function handleSaveBoard() {
    const isLevels = layout.type === 'levels'
    const toPayload = (t) => ({
      taskName: t.taskName,
      bossName: t.bossName,
      customBossName: oneName(t.customBossName),
      description: t.description,
      tileType: t.tileType,
      requirement: Number(t.requirement) || 1,
      points: Number(t.points) || 0,
      items: t.items,
    })
    const filled = tiles.filter((t) => t?.taskName?.trim())
    if (filled.length === 0) {
      setErr('Add at least one tile before saving.')
      return
    }
    setSaving(true)
    setMsg('')
    setErr('')
    try {
      const res = await updateBoard({
        eventId: eventId,
        bonusPoints: Number(bonus) || 0,
        boardType: layout.type,
        gridRows: layout.rows,
        gridCols: layout.cols,
        ...(isLevels && codewords ? { codewords: codewords.slice(0, layout.rows) } : {}),
        // Levels boards send every slot: the server skips the empty ones but
        // keeps the numbering, so each tile stays on its level.
        tiles: isLevels
          ? tiles.map((t) => toPayload(t?.taskName?.trim() ? t : emptyTile()))
          : filled.map(toPayload),
      })
      // An older backend ignores the board type: check it was stored.
      const stored = normalizeBoardSettings(
        await getBoardSettings(eventId).catch(() => null),
      )
      if (
        stored.type !== layout.type ||
        stored.rows !== layout.rows ||
        stored.cols !== layout.cols
      ) {
        setErr(
          'The tiles were saved, but the server did not store the bingo type/size. Deploy the updated flaskApp.py, then save again.',
        )
      } else {
        setMsg(res.message || 'Board saved')
      }
    } catch (e) {
      setErr(e.message || String(e))
    } finally {
      setSaving(false)
    }
  }

  const hasKcOnLevels =
    layout.type === 'levels' &&
    tiles.some((t) => t?.taskName?.trim() && t.tileType === 'KC')

  return (
    <div className="space-y-4">
      <Banner type="error" text={err} />
      <Banner type="success" text={msg} />

      <div className="sn-card p-4 space-y-3">
        <div className="flex gap-3 flex-wrap">
          <select
            value={eventId ?? ''}
            onChange={(e) => {
              const id = e.target.value ? Number(e.target.value) : null
              setEventId(id)
              if (id) load(id)
            }}
            className="sn-field p-2 text-white flex-grow min-w-[150px]"
          >
            <option value="">Select event...</option>
            {events.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </select>
          <button
            onClick={() => setShowNewEvent(true)}
            className="px-3 py-2 sn-btn sn-btn-emerald text-sm"
          >
            + New Event
          </button>
          <button
            onClick={() => setShowEditEvent(true)}
            disabled={!eventId}
            className="px-3 py-2 sn-btn sn-btn-indigo text-sm"
          >
            Edit Event
          </button>
          <button
            onClick={async () => {
              setSaving(true)
              setErr('')
              try {
                const r = await fetchKc({ event_id: eventId })
                setMsg(r.message || 'Synced')
              } catch (e) {
                setErr(e.message || String(e))
              } finally {
                setSaving(false)
              }
            }}
            disabled={!eventId || saving}
            className="px-3 py-2 sn-btn text-sm"
          >
            {saving ? 'Syncing...' : 'Sync KC from WOM'}
          </button>
          <button
            onClick={() => setShowCopy(true)}
            disabled={!eventId}
            className="px-3 py-2 sn-btn sn-btn-violet text-sm"
          >
            Copy from Event
          </button>
        </div>
      </div>

      <div className="sn-card p-6">
        <h2 className="sn-section-title mb-6 text-center">
          Bingo Board
        </h2>

        <div className="flex flex-wrap items-center justify-center gap-2 mb-4">
          <span className="text-sm text-slate-300 mr-1">Bingo type:</span>
          {[
            ['normal', 'Normal (5×5)'],
            ['levels', 'Levels'],
          ].map(([type, label]) => (
            <button
              key={type}
              disabled={loading}
              onClick={() =>
                layout.type !== type &&
                changeLayout(
                  type === 'normal' ? NORMAL_LAYOUT : { ...layout, type: 'levels' },
                )
              }
              className={`disabled:opacity-50 ${
                layout.type === type
                  ? 'sn-tab is-active'
                  : 'sn-tab'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {layout.type === 'levels' ? (
          <>
            <div className="flex flex-wrap items-center justify-center gap-4 mb-3 text-sm text-slate-300">
              <label className="flex items-center gap-2">
                Levels (rows):
                <select
                  value={layout.rows}
                  onChange={(e) => changeLayout({ ...layout, rows: Number(e.target.value) })}
                  className="p-2 sn-field text-white"
                >
                  {Array.from({ length: MAX_LEVELS }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-2">
                Tiles per level (columns):
                <select
                  value={layout.cols}
                  onChange={(e) => changeLayout({ ...layout, cols: Number(e.target.value) })}
                  className="p-2 sn-field text-white"
                >
                  {Array.from({ length: MAX_TILES_PER_LEVEL }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <p className="text-xs text-slate-400 text-center mb-4 max-w-2xl mx-auto">
              Only Level 1 is shown when the bingo starts. The next level is revealed
              to everyone as soon as any team completes every tile of the level
              before it. A team only scores on a level after completing the one
              before it. Levels boards have no bonus points.
            </p>
          </>
        ) : (
          <label className="block text-sm text-slate-300 mb-4 text-center">
            Bonus points per completed row/column:
            <input
              type="number"
              value={bonus}
              onChange={(e) => setBonus(e.target.value)}
              className="w-24 p-2 sn-field text-white text-center ml-2"
            />
          </label>
        )}

        {hasKcOnLevels && (
          <div className="mb-4">
            <Banner
              type="warning"
              text="Kill Count tiles don't track progress on this site yet, so a level with a KC tile can never be completed and every level after it stays locked. Use Unique Item Count or Raid/Item Points tiles on a Levels board."
            />
          </div>
        )}

        {loading ? (
          <Loading />
        ) : (
          <div
            className="mx-auto space-y-2"
            style={{
              maxWidth:
                layout.type === 'levels' ? Math.min(900, 72 + layout.cols * 140) : 700,
            }}
          >
            {Array.from({ length: layout.rows }, (_, r) => (
              <div key={r} className="flex gap-2">
                {layout.type === 'levels' && (
                  <div className="w-16 shrink-0 rounded-lg bg-sn-inset border border-sn-line flex items-center justify-center text-center text-xs font-bold text-sn-cyan leading-tight">
                    Level
                    <br />
                    {r + 1}
                  </div>
                )}
                <div
                  className="grid gap-2 flex-1"
                  style={{ gridTemplateColumns: `repeat(${layout.cols}, minmax(0, 1fr))` }}
                >
                  {Array.from({ length: layout.cols }, (_, c) => {
                    const i = r * layout.cols + c
                    const tile = tiles[i]
                    return (
                      <button
                        key={i}
                        onClick={() =>
                          setEditingTile({ tile: tile ?? emptyTile(), index: i })
                        }
                        className="relative rounded-lg border border-dashed border-sn-line bg-sn-raised hover:border-sn-cyan/50 hover:bg-white/5 cursor-pointer aspect-square w-full overflow-hidden"
                      >
                        {tile?.taskName ? (
                          <div className="p-1 text-left">
                            <span className="text-xs text-sn-cyan block break-words">
                              {tile.bossName === 'custom'
                                ? tile.customBossName
                                : tile.bossName}
                            </span>
                            <span className="text-[10px] text-white block break-words leading-tight">
                              {tile.taskName}
                            </span>
                            <span className="text-[10px] text-amber-400">
                              {tile.points} pts
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-500 text-xs">
                            Tile {layout.type === 'levels' ? c + 1 : i + 1}
                          </span>
                        )}
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        {!loading && layout.type === 'levels' && codewords && (
          <div className="mx-auto mt-6" style={{ maxWidth: Math.min(900, 72 + layout.cols * 140) }}>
            <h3 className="sn-card-title mb-1">Code words</h3>
            <p className="text-xs text-slate-400 mb-3">
              A team sees the code word of the level it is on, on the Board page after logging in
              with Discord. Leave a level empty to keep using the one before it. Save the board to
              save them.
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {codewords.slice(0, layout.rows).map((word, i) => (
                <label key={i} className="flex items-center gap-2 text-sm text-slate-300">
                  <span className="w-16 shrink-0">Level {i + 1}</span>
                  <input
                    value={word}
                    maxLength={100}
                    onChange={(e) =>
                      setCodewords((prev) => prev.map((w, k) => (k === i ? e.target.value : w)))
                    }
                    className="flex-1 min-w-0 p-2 sn-field text-white"
                  />
                </label>
              ))}
            </div>
          </div>
        )}

        <div className="flex justify-end mt-4">
          <button
            onClick={handleSaveBoard}
            disabled={saving || loading || incomplete}
            className="font-bold py-3 px-8 sn-btn sn-btn-emerald"
          >
            {saving ? 'Saving...' : 'Save Board'}
          </button>
        </div>
      </div>

      <div className="sn-card p-6">
        <h2 className="sn-section-title mb-4">Boss Images</h2>
        <BossImages bossImages={bossImages} setBossImages={setBossImages} />
      </div>

      {editingTile && (
        <TileModal
          tile={editingTile.tile}
          index={editingTile.index}
          title={
            layout.type === 'levels'
              ? `Edit Level ${Math.floor(editingTile.index / layout.cols) + 1} · Tile ${
                  (editingTile.index % layout.cols) + 1
                }`
              : undefined
          }
          bossList={bossList}
          bossItems={bossItems}
          onSave={saveTile}
          onClose={() => setEditingTile(null)}
        />
      )}

      {showNewEvent && (
        <EventModal
          title="Create New Event"
          onClose={() => setShowNewEvent(false)}
          onSave={async (data) => {
            await createEvent(data)
            await refreshEvents()
            setShowNewEvent(false)
          }}
        />
      )}

      {showEditEvent && (
        <EventModal
          title="Edit Event"
          event={events.find((e) => e.id === eventId)}
          onClose={() => setShowEditEvent(false)}
          onSave={async (data) => {
            await updateEvent({ event_id: eventId, ...data })
            await refreshEvents()
            setShowEditEvent(false)
          }}
        />
      )}

      {showCopy && (
        <CopyModal
          events={events}
          currentEventId={eventId}
          onClose={() => setShowCopy(false)}
          onCopy={async (sourceId) => {
            const r = await copyBoard({
              source_event_id: sourceId,
              target_event_id: eventId,
            })
            setMsg(r.message || 'Board copied')
            setShowCopy(false)
            load(eventId)
          }}
        />
      )}
    </div>
  )
}

function TileModal({ tile, index, title, bossList, bossItems, onSave, onClose }) {
  const [t, setT] = useState(tile)
  return (
    <Modal title={title ?? `Edit Tile #${index + 1}`} onClose={onClose} wide>
      <div className="space-y-3">
        {field('Boss Name', (
          <select
            value={t.bossName}
            onChange={(e) => setT({ ...t, bossName: e.target.value })}
            className={inputCls}
          >
            <option value="">Select a boss...</option>
            {bossList.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
            <option value="custom">-- Custom Name --</option>
          </select>
        ))}
        {t.bossName === 'custom' &&
          field('Custom Boss Name', (
            <input
              value={t.customBossName}
              onChange={(e) => setT({ ...t, customBossName: e.target.value })}
              placeholder="Enter custom boss name"
              className={inputCls}
            />
          ))}
        {field('Task Name', (
          <input
            required
            value={t.taskName}
            onChange={(e) => setT({ ...t, taskName: e.target.value })}
            placeholder="e.g., Get 5 unique drops"
            className={inputCls}
          />
        ))}
        {field('Description / Sub-text', (
          <textarea
            rows={2}
            value={t.description}
            onChange={(e) => setT({ ...t, description: e.target.value })}
            placeholder="Extra details"
            className={inputCls}
          />
        ))}
        {field('Tile Type', (
          <select
            value={t.tileType}
            onChange={(e) => setT({ ...t, tileType: e.target.value })}
            className={inputCls}
          >
            {Object.entries(TILE_TYPE_LABELS).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        ))}
        {field('Requirement', (
          <input
            type="number"
            min={1}
            value={t.requirement}
            onChange={(e) => setT({ ...t, requirement: e.target.value })}
            className={inputCls}
          />
        ))}
        {field('Tile Points', (
          <input
            type="number"
            min={0}
            value={t.points}
            onChange={(e) => setT({ ...t, points: e.target.value })}
            className={inputCls}
          />
        ))}
        {t.tileType !== 'KC' && (
          <div>
            <p className="text-sm font-medium text-slate-300 mb-1">Unique Items</p>
            <ItemPicker
              boss={t.bossName === 'custom' ? t.customBossName : t.bossName}
              showPoints={t.tileType === 'Points'}
              bossItems={bossItems}
              text={t.items}
              onChange={(items) => setT({ ...t, items })}
            />
          </div>
        )}
        {field('Items that count (tick them above, or type your own, comma-separated)', (
          <textarea
            rows={3}
            value={t.items}
            onChange={(e) => setT({ ...t, items: e.target.value })}
            placeholder="e.g., twisted bow, scythe of vitur"
            className={inputCls}
          />
        ))}
        <div className="flex gap-3 pt-2">
          <button
            onClick={onClose}
            className="px-4 py-2 sn-btn sn-btn-muted text-sm"
          >
            Cancel
          </button>
          <button
            onClick={() => onSave({ index, data: t })}
            className="px-4 py-2 sn-btn text-sm font-bold"
          >
            Save Tile
          </button>
        </div>
      </div>
    </Modal>
  )
}

// Event times are stored in the database in UTC (the server and the Discord
// bot use UTC, and the API sends them marked "GMT"). The Builder shows and
// takes them in the browser's local time and converts on the way in and out.

// Convert a stored (UTC) date string to a datetime-local input value (local time).
function toDatetimeLocal(value) {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

// Convert a datetime-local value (local time) to a MySQL datetime string in UTC.
function fromDatetimeLocal(value) {
  if (!value) return ''
  const d = new Date(value) // a datetime-local value is read as local time
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:00`
}

// "Europe/Amsterdam (UTC+1)" for the time zone note in the event form.
function localZoneLabel(value) {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'local time'
  const d = value ? new Date(value) : new Date()
  const mins = -(Number.isNaN(d.getTime()) ? new Date() : d).getTimezoneOffset()
  const sign = mins >= 0 ? '+' : '-'
  const h = Math.floor(Math.abs(mins) / 60)
  const m = Math.abs(mins) % 60
  return `${zone} (UTC${sign}${h}${m ? ':' + String(m).padStart(2, '0') : ''})`
}

function EventModal({ title, event, onSave, onClose }) {
  const [name, setName] = useState(event?.name ?? '')
  const [start, setStart] = useState(toDatetimeLocal(event?.start_date))
  const [end, setEnd] = useState(toDatetimeLocal(event?.end_date))
  const [womId, setWomId] = useState(event?.wom_id ?? '')

  return (
    <Modal title={title} onClose={onClose}>
      <div className="space-y-3">
        {field('Name', (
          <input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
        ))}
        {field('Start Date & Time', (
          <input type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} className={inputCls} />
        ))}
        {field('End Date & Time', (
          <input type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} className={inputCls} />
        ))}
        <p className="text-xs text-slate-400">
          Times are in your own time zone, {localZoneLabel(start)}. They are saved in UTC,
          so everyone sees them in their own local time.
        </p>
        {event &&
          field('WiseOldMan Competition ID', (
            <input type="number" value={womId} onChange={(e) => setWomId(e.target.value)} className={inputCls} />
          ))}
        <div className="flex gap-3 pt-2">
          <button onClick={onClose} className="px-4 py-2 sn-btn sn-btn-muted text-sm">
            Cancel
          </button>
          <button
            onClick={() =>
              onSave({
                name,
                start_date: fromDatetimeLocal(start),
                end_date: fromDatetimeLocal(end),
                wom_id: womId || undefined,
              })
            }
            className="px-4 py-2 sn-btn text-sm font-bold"
          >
            {event ? 'Save' : 'Create'}
          </button>
        </div>
      </div>
    </Modal>
  )
}

function CopyModal({ events, currentEventId, onCopy, onClose }) {
  const [source, setSource] = useState('')
  return (
    <Modal title="Copy Board from Event" onClose={onClose}>
      <p className="text-sm text-slate-400 mb-3">
        Select an event to copy its board tiles from:
      </p>
      <div className="space-y-2">
        {events
          .filter((e) => e.id !== currentEventId)
          .map((e) => (
            <label key={e.id} className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="copySource"
                checked={source === String(e.id)}
                onChange={() => setSource(String(e.id))}
              />
              {e.name}
            </label>
          ))}
      </div>
      <div className="flex gap-3 pt-4">
        <button onClick={onClose} className="px-4 py-2 sn-btn sn-btn-muted text-sm">
          Cancel
        </button>
        <button
          onClick={() => source && onCopy(Number(source))}
          disabled={!source}
          className="px-4 py-2 sn-btn text-sm font-bold"
        >
          Copy Board
        </button>
      </div>
    </Modal>
  )
}

function BossImages({ bossImages, setBossImages }) {
  const [bossName, setBossName] = useState('')
  const [url, setUrl] = useState('')
  const [editingId, setEditingId] = useState(null)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  async function save() {
    setMsg('')
    setErr('')
    try {
      const name = oneName(bossName)
      if (!name) throw new Error('Fill in the boss name.')
      // One picture per boss: with two, the tile would be on the board twice
      const same = bossImages.find((b) => b.id !== editingId && bossKey(b.bossName) === bossKey(name))
      if (same && editingId) throw new Error(`${same.bossName} already has a picture. Edit that one.`)
      const id = editingId ?? same?.id
      const res = await updateBossImage(
        id ? { id, bossName: name, bossImageUrl: url } : { bossName: name, bossImageUrl: url },
      )
      setMsg(res.message || 'Saved')
      setBossName('')
      setUrl('')
      setEditingId(null)
      const fresh = await getBossImages()
      setBossImages(fresh)
    } catch (e) {
      setErr(e.message || String(e))
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex gap-2 flex-wrap">
        <input
          value={bossName}
          onChange={(e) => setBossName(e.target.value)}
          placeholder="Boss name"
          className="p-2 sn-field text-white text-sm"
        />
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="Image URL"
          className="p-2 sn-field text-white text-sm flex-grow"
        />
        <button
          onClick={save}
          className="px-3 py-2 sn-btn text-sm"
        >
          {editingId ? 'Update' : 'Add'}
        </button>
        {editingId && (
          <button
            onClick={() => {
              setEditingId(null)
              setBossName('')
              setUrl('')
            }}
            className="px-3 py-2 sn-btn sn-btn-muted text-sm"
          >
            Cancel
          </button>
        )}
      </div>
      {err && <p className="text-rose-400 text-sm">{err}</p>}
      {msg && <p className="text-emerald-400 text-sm">{msg}</p>}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 max-h-60 overflow-y-auto">
        {bossImages.map((b) => (
          <div
            key={b.id}
            className="bg-sn-inset p-2 rounded flex items-center gap-2 text-sm"
          >
            <span className="flex-grow truncate">{b.bossName}</span>
            <button
              onClick={() => {
                setEditingId(b.id)
                setBossName(b.bossName)
                setUrl(b.bossImageUrl ?? '')
              }}
              className="text-sn-cyan hover:underline"
            >
              Edit
            </button>
            <button
              onClick={async () => {
                try {
                  await deleteBossImage({ id: b.id })
                  setBossImages(await getBossImages())
                } catch (e) {
                  setErr(e.message || String(e))
                }
              }}
              className="text-rose-400 hover:underline"
            >
              Del
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}

// ---------- TEAMS TAB ----------
function TeamsTab({ selectedEventId }) {
  const [teams, setTeams] = useState([])
  const [members, setMembers] = useState([])
  const [users, setUsers] = useState([])
  const [icons, setIcons] = useState(null) // null = could not be loaded
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')

  const [importText, setImportText] = useState('')
  const [newName, setNewName] = useState('')
  const [captainId, setCaptainId] = useState('')
  const [cocaptainId, setCocaptainId] = useState('')

  async function load() {
    setLoading(true)
    try {
      const [t, m, u, i] = await Promise.all([
        getTeams(selectedEventId),
        getTeamMembers(selectedEventId),
        getUsersList(),
        getTeamIcons(selectedEventId).catch(() => null),
      ])
      setIcons(i)
      setTeams(t)
      setMembers(m)
      setUsers(u)
    } catch (e) {
      setErr(e.message || String(e))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedEventId])

  const membersByTeam = useMemo(() => {
    const m = {}
    members.forEach((x) => {
      if (!m[x.team_id]) m[x.team_id] = []
      m[x.team_id].push(x)
    })
    return m
  }, [members])

  // The teammembers endpoint does not return user_id, so resolve it by
  // matching displayName against the users list.
  const userByDisplay = useMemo(() => {
    const m = {}
    users.forEach((u) => (m[u.displayName] = u.userId))
    return m
  }, [users])

  const teamIds = teams.map((t) => t.id).sort((a, b) => a - b) // decides the colour of the flags

  if (loading) return <Loading />

  return (
    <div className="space-y-6">
      <Banner type="error" text={err} />
      <Banner type="success" text={msg} />

      <p className="text-sm text-slate-300">
        Teams made in the <Link to="/draft" className="text-sn-cyan font-semibold hover:underline">draft</Link> show up here by themselves.
      </p>

      <div className="sn-card p-4 space-y-2">
        <h2 className="sn-card-title">Import Teams</h2>
        <p className="text-xs text-slate-400">
          Format: TeamName, DisplayName, RSN, DisplayName, RSN... (captain first,
          co-captain second)
        </p>
        <textarea
          value={importText}
          onChange={(e) => setImportText(e.target.value)}
          rows={4}
          placeholder="Baldies, Box, box rsn, Homer, homer alt"
          className="w-full p-3 font-mono text-xs sn-field text-white"
        />
        <button
          onClick={async () => {
            try {
              const r = await importTeams({ event_id: selectedEventId, lines: importText })
              setMsg(r.message || 'Imported')
              await load()
            } catch (e) {
              setErr(e.message || String(e))
            }
          }}
          className="px-3 py-2 sn-btn sn-btn-violet text-sm"
        >
          Import
        </button>
      </div>

      <div className="flex gap-3 flex-wrap items-end">
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Team Name"
          className={inputCls + ' max-w-[200px]'}
        />
        <select value={captainId} onChange={(e) => setCaptainId(e.target.value)} className={inputCls + ' max-w-[200px]'}>
          <option value="">Captain *</option>
          {users.map((u) => (
            <option key={u.userId} value={u.userId}>
              {u.displayName}
            </option>
          ))}
        </select>
        <select value={cocaptainId} onChange={(e) => setCocaptainId(e.target.value)} className={inputCls + ' max-w-[200px]'}>
          <option value="">None (Co-Captain)</option>
          {users.map((u) => (
            <option key={u.userId} value={u.userId}>
              {u.displayName}
            </option>
          ))}
        </select>
        <button
          onClick={async () => {
            try {
              await addTeam({
                event_id: selectedEventId,
                name: newName,
                captain_userid: captainId,
                cocaptain_userid: cocaptainId || null,
              })
              setNewName('')
              setCaptainId('')
              setCocaptainId('')
              await load()
            } catch (e) {
              setErr(e.message || String(e))
            }
          }}
          disabled={!newName || !captainId}
          className="px-3 py-2 sn-btn sn-btn-emerald text-sm h-[42px]"
        >
          Add Team
        </button>
      </div>

      {teams.map((team) => {
        const roster = membersByTeam[team.id] ?? []
        const used = new Set(roster.map((m) => m.displayName))
        return (
          <div key={team.id} className="sn-card p-4 space-y-3">
            <div className="flex items-center gap-3 flex-wrap">
              <input
                defaultValue={team.name}
                onBlur={async (e) => {
                  try {
                    await updateTeam({ team_id: team.id, name: e.target.value })
                  } catch (err2) {
                    setErr(err2.message || String(err2))
                  }
                }}
                className="text-xl font-bold text-sn-cyan bg-transparent border-b border-sn-line w-40"
              />
              <button
                onClick={async () => {
                  if (confirm('Delete this team?')) {
                    await deleteTeam({ team_id: team.id })
                    await load()
                  }
                }}
                className="text-rose-400 hover:underline text-sm"
              >
                Delete Team
              </button>
            </div>

            <div className="flex items-center gap-3">
              {team.image_url ? (
                <img
                  src={team.image_url}
                  alt={team.name}
                  className="w-12 h-12 rounded object-cover bg-sn-inset"
                />
              ) : (
                <div className="w-12 h-12 rounded bg-sn-inset border border-sn-line flex items-center justify-center text-slate-500 text-[10px]">
                  Logo
                </div>
              )}
              <label className="px-3 py-2 sn-btn text-sm cursor-pointer">
                Upload Logo
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/gif,image/webp"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files && e.target.files[0]
                    if (!file) return
                    try {
                      setErr('')
                      setMsg('')
                      await uploadTeamImage(team.id, file)
                      setMsg('Logo uploaded')
                      await load()
                    } catch (err2) {
                      setErr(err2.message || String(err2))
                    } finally {
                      e.target.value = ''
                    }
                  }}
                />
              </label>
            </div>

            {icons && (
              <TeamIcon
                team={team}
                colour={teamColour(teamIds.indexOf(team.id))}
                icon={icons[team.id]}
                onSaved={(icon) => {
                  setIcons({ ...icons, [team.id]: icon })
                  setErr('')
                  setMsg(`Chat icon of ${team.name} saved`)
                }}
              />
            )}

            <div className="flex gap-3 flex-wrap text-sm">
              <span className="text-slate-400">Capt: {team.captain_name ?? '—'}</span>
              <span className="text-slate-400">CoCapt: {team.cocaptain_name ?? '—'}</span>
            </div>

            <div className="space-y-1">
              {roster.map((m, i) => (
                <div key={`${m.team_id}-${i}`} className="flex items-center gap-2 text-sm">
                  <span className="w-40">{m.displayName}</span>
                  <RsnSelect
                    member={m}
                    onChange={async (rsn) => {
                      const set = (value) =>
                        setMembers((list) => list.map((x) => (x.team_id === m.team_id && x.displayName === m.displayName ? { ...x, rsn: value } : x)))
                      set(rsn)
                      try {
                        await updateMemberRsn({ team_id: team.id, user_id: userByDisplay[m.displayName], rsn })
                        setErr('')
                      } catch (err2) {
                        set(m.rsn)
                        setErr(err2.message || String(err2))
                      }
                    }}
                  />
                  <button
                    onClick={async () => {
                      await removeTeamMember({
                        team_id: team.id,
                        user_id: userByDisplay[m.displayName],
                      })
                      await load()
                    }}
                    className="text-rose-400 hover:underline text-xs"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>

            <AddMember
              users={users.filter((u) => !used.has(u.displayName))}
              onAdd={async (userId) => {
                await addTeamMember({ team_id: team.id, user_id: userId })
                await load()
              }}
            />
          </div>
        )
      })}
    </div>
  )
}

function AddMember({ users, onAdd }) {
  const [userId, setUserId] = useState('')
  return (
    <div className="flex items-center gap-2 text-sm">
      <select value={userId} onChange={(e) => setUserId(e.target.value)} className={inputCls + ' max-w-[200px]'}>
        <option value="">Add member...</option>
        {users.map((u) => (
          <option key={u.userId} value={u.userId}>
            {u.displayName}
          </option>
        ))}
      </select>
      <button
        onClick={async () => {
          if (userId) {
            await onAdd(userId)
            setUserId('')
          }
        }}
        disabled={!userId}
        className="px-3 py-2 sn-btn"
      >
        + Add
      </button>
    </div>
  )
}

// ---------- RULES TAB ----------
// Text that isn't saved yet stays in this browser, so changing tab or bingo loses nothing.
const RULES_HELP = [
  ['# Alts', 'a heading, starts a new block'],
  ['## Healers', 'a smaller heading in that block'],
  ['- A rule', 'a point in a list'],
  ['  - More about it', 'a point below it: two spaces first'],
  ['1. First', 'a numbered point'],
  ['**important**', 'bold'],
  ['[text](https://...)', 'a link'],
  ['![text](https://...)', 'a picture, on a line of its own'],
]

function RulesTab({ selectedEventId, events }) {
  const key = `bingo_rules_draft_${selectedEventId}`
  const [saved, setSaved] = useState(null) // what the server has: { id, rules, saved_at }
  const [text, setText] = useState('')
  const [base, setBase] = useState(null) // the version the text was made from
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const changed = saved != null && text !== saved.rules

  function forget() {
    try {
      localStorage.removeItem(key)
    } catch {
      /* no storage, nothing to forget */
    }
  }

  function edit(value) {
    setText(value)
    setMsg('')
    try {
      if (value === saved.rules) localStorage.removeItem(key)
      else localStorage.setItem(key, JSON.stringify({ base, text: value }))
    } catch {
      /* no storage: the text is only kept while this page is open */
    }
  }

  useEffect(() => {
    let active = true
    if (!selectedEventId) return undefined
    getRules(selectedEventId)
      .then((r) => {
        if (!active) return
        let draft = null
        try {
          draft = JSON.parse(localStorage.getItem(key))
        } catch {
          /* no draft */
        }
        const use = typeof draft?.text === 'string' && draft.text !== r.rules
        setSaved(r)
        setText(use ? draft.text : r.rules)
        setBase(use ? draft.base : r.id)
        if (use && draft.base !== r.id) {
          setErr('Your changes from last time are back, but somebody else saved these rules since. Copy your text, choose Discard changes and put your changes in again.')
        } else if (use) setMsg('Your changes from last time are back. They are not saved yet.')
      })
      .catch((e) => active && setErr(`Could not load the rules: ${e.message || e}`))
    return () => {
      active = false
    }
  }, [selectedEventId, key])

  async function save() {
    setMsg('')
    setErr('')
    setBusy(true)
    try {
      const r = await saveRules({ event_id: selectedEventId, rules: text, last_id: base })
      setSaved(r)
      setText(r.rules)
      setBase(r.id)
      forget()
      setMsg('Rules saved')
    } catch (e) {
      setErr(e.message || String(e))
    } finally {
      setBusy(false)
    }
  }

  async function copyFrom(id) {
    if (!id || (text.trim() && !window.confirm('Replace the text in the box with the rules of that bingo?'))) return
    setMsg('')
    setErr('')
    try {
      const r = await getRules(id)
      if (!r.rules) setErr('That bingo has no rules.')
      else {
        edit(r.rules)
        setMsg('Copied. Check the dates, then save.')
      }
    } catch (e) {
      setErr(e.message || String(e))
    }
  }

  function discard() {
    if (!window.confirm('Throw away your changes and go back to the saved rules?')) return
    forget()
    setText(saved.rules)
    setBase(saved.id)
    setMsg('')
    setErr('')
  }

  if (!saved && !err) return <Loading />
  return (
    <div className="space-y-4">
      <Banner type="error" text={err} />
      <Banner type="success" text={msg} />
      <div className="flex flex-wrap items-center gap-3">
        <button onClick={save} disabled={!changed || busy} className="px-4 py-2 sn-btn sn-btn-emerald text-sm disabled:opacity-50">
          {busy ? 'Saving...' : 'Save Rules'}
        </button>
        {changed && (
          <button onClick={discard} disabled={busy} className="px-4 py-2 sn-btn text-sm">
            Discard changes
          </button>
        )}
        <select
          value=""
          onChange={(e) => copyFrom(Number(e.target.value))}
          disabled={!saved || busy}
          className="sn-select"
          aria-label="Copy the rules of another bingo"
        >
          <option value="">Copy from another bingo...</option>
          {events
            .filter((e) => e.id !== selectedEventId)
            .map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
        </select>
        <Link to="/rules" className="text-sn-cyan hover:underline">
          Open the rules page
        </Link>
        {changed && <span className="text-sm text-amber-400">Not saved yet</span>}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div>
          <textarea
            value={text}
            onChange={(e) => edit(e.target.value)}
            disabled={!saved || busy}
            maxLength={50000}
            aria-label="Rules"
            placeholder={'# Objective\nCollect as many tiles as possible with your team.\n\n# Rules\n- First rule'}
            className="w-full h-[70vh] p-3 text-sm resize-y sn-field text-white"
          />
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs text-slate-400">
            {RULES_HELP.map(([mark, what]) => (
              <div key={mark} className="contents">
                <dt className="font-mono text-slate-300 whitespace-pre">{mark}</dt>
                <dd>{what}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="sn-card p-5 lg:max-h-[70vh] overflow-y-auto">
          {text.trim() ? <RulesText text={text} /> : <p className="text-slate-400">What you type appears here.</p>}
        </div>
      </div>
    </div>
  )
}

// ---------- BOSS NAMES ----------
// Other names of a boss and groups of bosses, with a list of what isn't linked yet.
function BossNames({ selectedEventId, version }) {
  const [links, setLinks] = useState(null) // null: the server doesn't have them (yet)
  const [others, setOthers] = useState('')
  const [groupText, setGroupText] = useState('')
  const [data, setData] = useState(null)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [saving, setSaving] = useState(false)

  function show(list) {
    setBossNames(list)
    setLinks(list)
    setOthers(namesToText(list, false))
    setGroupText(namesToText(list, true))
  }

  useEffect(() => {
    getBossNames()
      .then(show)
      .catch((e) => setErr(`Could not load the boss names: ${e.message || e}`))
  }, [])

  // Again after the rates or the mapping are saved
  useEffect(() => {
    let active = true
    setData(null)
    if (!selectedEventId) return undefined
    Promise.all([getRsnKc(selectedEventId), getBoard(selectedEventId), getBossMapping(), getBossEhb(selectedEventId)])
      .then(([kc, board, mapping, ehbList]) => active && setData({ kc, board, mapping, ehbList }))
      .catch((e) => active && setErr(`Could not check the names: ${e.message || e}`))
    return () => {
      active = false
    }
  }, [selectedEventId, version])

  // The names are kept outside React, so `links` is here to check again after saving
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const open = useMemo(() => data && findUnlinked(data), [data, links])

  async function save() {
    setMsg('')
    setErr('')
    setSaving(true)
    try {
      const r = await saveBossNames([...textToNames(others, false), ...textToNames(groupText, true)])
      show(await getBossNames())
      setMsg(r.message || 'Saved')
    } catch (e) {
      setErr(e.message || String(e))
    } finally {
      setSaving(false)
    }
  }

  const box = (label, hint, value, onChange) => (
    <label className="block">
      <span className="block text-sm font-medium text-slate-300">{label}</span>
      <span className="block text-xs text-slate-400 mb-2">{hint}</span>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={!links || saving}
        spellCheck={false}
        className="w-full h-64 p-3 font-mono text-sm resize-y sn-field text-white"
      />
    </label>
  )
  const lists = open && [
    ['Killed, but without an EHB rate (counts as 0 hours)', open.kills.map((k) => `${k.name} (${k.kills} kills)`)],
    ['Bosses without an EHB rate', open.missing],
    ['EHB rates that no WiseOldMan boss uses', open.rates],
    ['Tiles without a boss', open.tiles],
  ].filter(([, names]) => names.length)

  return (
    <div className="sn-card p-4">
      <h2 className="sn-section-title mb-1">Boss names</h2>
      <p className="text-xs text-slate-400 mb-4">For all bingos. Write our name, then =, then the names that go with it.</p>
      <div className="space-y-3 mb-3">
        <Banner type="error" text={err} />
        <Banner type="success" text={msg} />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {box('Other names for one boss', "Kree'arra = Kree arra, Arma", others, setOthers)}
        {box('Groups (one tile, several bosses)', 'Slayer bosses = Cerberus, Kraken', groupText, setGroupText)}
        <div>
          <p className="text-sm font-medium text-slate-300">Not linked in this bingo</p>
          <p className="text-xs text-slate-400 mb-2">Checked with what is saved.</p>
          {!open && !err && <p className="text-sm text-slate-400">Checking...</p>}
          {open && !data.ehbList.length && (
            <p className="text-sm text-amber-400 mb-3">This bingo has no EHB rates yet.</p>
          )}
          {open && lists.length === 0 && data.ehbList.length > 0 && (
            <p className="text-sm text-emerald-400">Everything is linked.</p>
          )}
          <div className="max-h-64 overflow-y-auto">
            {open &&
              data.ehbList.length + open.tiles.length > 0 &&
              lists
                .filter(([, names]) => data.ehbList.length || names === open.tiles)
                .map(([title, names]) => (
                  <div key={title} className="mb-3 text-sm">
                    <p className="text-amber-400">{title}</p>
                    <p className="text-slate-300 break-words">{names.join(', ')}</p>
                  </div>
                ))}
          </div>
        </div>
      </div>
      <button
        onClick={save}
        disabled={!links || saving}
        className="mt-3 px-3 py-2 sn-btn sn-btn-emerald text-sm disabled:opacity-50"
      >
        {saving ? 'Saving...' : 'Save Boss Names'}
      </button>
    </div>
  )
}

// ---------- ITEMS & EHB TAB ----------
function ItemsTab({ selectedEventId }) {
  const [itemsText, setItemsText] = useState('')
  const [ehbText, setEhbText] = useState('')
  const [dropNamesText, setDropNamesText] = useState('')
  const [mappingText, setMappingText] = useState('')
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  // Which bingo the texts belong to. Saving waits for it, so one bingo's list
  // can never end up in another one while switching.
  const [saves, setSaves] = useState(0)
  const [loadedFor, setLoadedFor] = useState(null)
  const ready = loadedFor != null && loadedFor === selectedEventId

  useEffect(() => {
    let active = true
    setLoadedFor(null)
    setItemsText('')
    setEhbText('')
    setMsg('')
    setErr('')
    ;(async () => {
      try {
        const [items, ehb, dropNames, mapping] = await Promise.all([
          getBossItems(selectedEventId),
          getBossEhb(selectedEventId),
          getDropNames(),
          getBossMapping(),
        ])
        if (!active) return
        setItemsText(
          items.map((i) => `${i.bossName}, ${i.item}, ${i.itemPoints}, ${i.droprate}, ${i.hoursToGetDrop}`).join('\n'),
        )
        setEhbText(ehb.map((e) => `${e.boss}, ${e.ehb}`).join('\n'))
        setDropNamesText(dropNames.map((d) => `${d.name}, ${d.value}`).join('\n'))
        setMappingText(mapping.map((m) => `${m.wom_metric}, ${m.boss_name}`).join('\n'))
        setLoadedFor(selectedEventId)
      } catch (e) {
        if (active) setErr(e.message || String(e))
      }
    })()
    return () => {
      active = false
    }
  }, [selectedEventId])

  async function save(action) {
    setMsg('')
    setErr('')
    try {
      await action()
      setSaves((n) => n + 1)
    } catch (e) {
      setErr(e.message || String(e))
    }
  }

  function parseItems() {
    return itemsText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => {
        const [bossName, item, itemPoints, droprate, hoursToGetDrop] = l.split(',').map((s) => s.trim())
        return {
          bossName: oneName(bossName),
          item: item || '',
          itemPoints: Number(itemPoints) || 0,
          droprate: Number(droprate) || 0,
          hoursToGetDrop: Number(hoursToGetDrop) || 0,
        }
      })
  }

  return (
    <div className="space-y-4">
      <Banner type="error" text={err} />
      <Banner type="success" text={msg} />

      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-4 gap-6">
        <TextAreaCard
          title="Item Point Values"
          hint="Only for the bingo selected at the top. bossName, item, itemPoints, droprate, hoursToGetDrop"
          value={itemsText}
          onChange={setItemsText}
          buttonLabel="Save Items"
          disabled={!ready}
          onSave={() => save(async () => {
            const r = await massUpdateItems(selectedEventId, parseItems())
            setMsg(r.message || 'Saved')
          })}
        />
        <TextAreaCard
          title="Boss EHB Rates"
          hint="Only for the bingo selected at the top. boss, ehb"
          value={ehbText}
          onChange={setEhbText}
          buttonLabel="Save EHB"
          disabled={!ready}
          onSave={() => save(async () => {
            const list = ehbText
              .split('\n')
              .map((l) => l.trim())
              .filter(Boolean)
              .map((l) => {
                const [boss, ehb] = l.split(',').map((s) => s.trim())
                return { boss, ehb: Number(ehb) || 0 }
              })
            const r = await massUpdateEhb(selectedEventId, list)
            setMsg(r.message || 'Saved')
          })}
        />
        <TextAreaCard
          title="Drop Names (Discord)"
          hint="drop name, point value"
          value={dropNamesText}
          onChange={setDropNamesText}
          buttonLabel="Save"
          onSave={() => save(async () => {
            const list = dropNamesText
              .split('\n')
              .map((l) => l.trim())
              .filter(Boolean)
              .map((l) => {
                const [name, value] = l.split(',').map((s) => s.trim())
                return { name, value: Number(value) || 0 }
              })
            const r = await massUpdateDropNames(list)
            setMsg(r.message || 'Saved')
          })}
          extraButton={{
            label: 'Sync from Tiles',
            onClick: async () => {
              const r = await syncDropNames({ event_id: selectedEventId })
              setMsg(r.message || 'Synced')
            },
          }}
        />
        <TextAreaCard
          title="Boss Mapping (WiseOldMan)"
          hint="wom_metric, boss name. More of them can have the same boss name."
          value={mappingText}
          onChange={setMappingText}
          buttonLabel="Save Mapping"
          onSave={() => save(async () => {
            const list = mappingText
              .split('\n')
              .map((l) => l.trim())
              .filter(Boolean)
              .map((l) => {
                const [wom_metric, boss_name] = l.split(',').map((s) => s.trim())
                return { wom_metric, boss_name }
              })
            const r = await saveBossMapping(list)
            setMsg(r.message || 'Saved')
          })}
        />
      </div>

      <BossNames selectedEventId={selectedEventId} version={saves} />
    </div>
  )
}

function TextAreaCard({ title, hint, value, onChange, buttonLabel, onSave, extraButton, disabled = false }) {
  return (
    <div className="sn-card p-4 flex flex-col">
      <h2 className="sn-section-title mb-3">{title}</h2>
      <p className="text-xs text-slate-400 mb-2">{hint}</p>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        className="w-full h-80 p-3 font-mono text-sm resize-y sn-field text-white"
      />
      <div className="flex gap-2 mt-3">
        <button
          onClick={onSave}
          disabled={disabled}
          className="px-3 py-2 sn-btn sn-btn-emerald text-sm disabled:opacity-50"
        >
          {buttonLabel}
        </button>
        {extraButton && (
          <button
            onClick={extraButton.onClick}
            className="px-3 py-2 sn-btn sn-btn-violet text-sm"
          >
            {extraButton.label}
          </button>
        )}
      </div>
    </div>
  )
}

// ---------- DROPS TAB ----------
function DropsTab({ selectedEventId }) {
  const [drops, setDrops] = useState([])
  const [loading, setLoading] = useState(true)
  const [confirmId, setConfirmId] = useState(null)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  async function load() {
    setLoading(true)
    try {
      setDrops(await getDrops(selectedEventId))
    } catch (e) {
      setErr(e.message || String(e))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedEventId])

  if (loading) return <Loading />

  return (
    <div className="space-y-4">
      <LevelApprovals eventId={selectedEventId} />

      <h2 className="sn-section-title">
        Manual Drop → Remove Bingo Flag
      </h2>
      <p className="text-sm text-slate-400">
        Remove the bingo flag (bingo = 0) from a submission so it no longer counts
        toward the board.
      </p>
      <Banner type="error" text={err} />
      <Banner type="success" text={msg} />

      <div className="sn-card p-0 overflow-hidden">
        <table className="sn-table w-full text-sm">
          <thead>
            <tr className="text-left">
              <th className="px-4 py-3">ID</th>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Submitter</th>
              <th className="px-4 py-3">Drop</th>
              <th className="px-4 py-3">Action</th>
            </tr>
          </thead>
          <tbody>
            {drops.map((d) => (
              <tr key={d.Id} className="hover:bg-sn-hover">
                <td className="px-4 py-3">{d.Id}</td>
                <td className="px-4 py-3">
                  {d.reviewedDate ? new Date(d.reviewedDate).toLocaleDateString() : '—'}
                </td>
                <td className="px-4 py-3">{d.submitter ?? '—'}</td>
                <td className="px-4 py-3">{d.notes}</td>
                <td className="px-4 py-3">
                  {confirmId === d.Id ? (
                    <span className="flex gap-2">
                      <button
                        onClick={async () => {
                          try {
                            const r = await removeBingoFlag({ submission_id: d.Id })
                            setMsg(r.message || 'Removed')
                            setConfirmId(null)
                            await load()
                          } catch (e) {
                            setErr(e.message || String(e))
                          }
                        }}
                        className="px-2 py-1 sn-btn sn-btn-rose text-xs"
                      >
                        Confirm removal
                      </button>
                      <button
                        onClick={() => setConfirmId(null)}
                        className="px-2 py-1 sn-btn sn-btn-muted text-xs"
                      >
                        Cancel
                      </button>
                    </span>
                  ) : (
                    <button
                      onClick={() => setConfirmId(d.Id)}
                      className="px-2 py-1 sn-btn sn-btn-rose text-xs"
                    >
                      Remove Bingo
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ---------- LEVELS: APPROVALS ----------
// Levels boards only: drops that didn't count because the team hadn't unlocked
// the tile's level yet when the drop was approved, and the drops an admin
// approved anyway (they count as soon as the team unlocks the level).
function LevelApprovals({ eventId }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState(null)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  async function load({ silent = false } = {}) {
    if (!eventId) {
      setData(null)
      setLoading(false)
      return
    }
    if (!silent) setLoading(true)
    try {
      const meta = await loadBoardMeta(eventId)
      if (!meta.settings.isLevels) {
        setData({ meta })
        return
      }
      const [board, tileItems, members, teams, drops, bossItems] = await Promise.all([
        getBoard(eventId),
        getTileItems(eventId),
        getTeamMembers(eventId),
        getTeams(eventId),
        getDrops(eventId),
        getBossItems(eventId),
      ])
      setData({ meta, board, tileItems, members, teams, drops, bossItems })
    } catch (e) {
      setErr(e.message || String(e))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    setMsg('')
    setErr('')
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventId])

  const view = useMemo(() => {
    if (!data?.meta?.settings?.isLevels) return null
    const { meta, board, tileItems, members, teams, drops, bossItems } = data
    const state = computeLevelState({
      settings: meta.settings,
      overrides: meta.overrides,
      board,
      drops,
      nameToTeam: buildNameToTeam(members),
      tileItems,
      itemPointsMap: buildItemPointsMap(bossItems),
    })
    const teamName = {}
    teams.forEach((t) => (teamName[t.id] = t.name))
    const indexById = new Map(board.map((t, i) => [t.tile_id ?? t.id, i]))
    // Tiles of a drop with their level and when the team unlocked that level.
    const describe = (ids, teamId) =>
      [...ids]
        .map((id) => {
          const i = indexById.get(id)
          const level = state.levelOf[id]
          const unlockedAt =
            level === 0 ? null : state.teams[teamId]?.completedAt?.[level - 1] ?? null
          return {
            id,
            label: tileLabel(board[i], i, meta.settings),
            name: board[i]?.text || board[i]?.sub_text || '',
            level,
            unlocked: level === 0 || (state.teams[teamId]?.completed ?? 0) >= level,
            unlockedAt,
          }
        })
        .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }))
    const rows = []
    drops.forEach((d) => {
      const info = state.dropInfo[d.Id]
      if (!info || (!info.notCounted.size && !info.approved)) return
      rows.push({
        drop: d,
        info,
        team: info.teamId != null ? teamName[info.teamId] ?? `Team ${info.teamId}` : null,
        notCounted: describe(info.notCounted, info.teamId),
        waiting: describe(info.waiting, info.teamId),
        counted: describe(info.counted, info.teamId),
      })
    })
    rows.sort((a, b) => dropTime(b.drop) - dropTime(a.drop))
    return {
      blocked: rows.filter((r) => !r.info.approved),
      approved: rows.filter((r) => r.info.approved),
    }
  }, [data])

  async function setApproval(drop, approve) {
    setBusyId(drop.Id)
    setMsg('')
    setErr('')
    try {
      const r = await (approve ? addLevelOverride : removeLevelOverride)({
        event_id: eventId,
        submission_id: drop.Id,
      })
      setMsg(r.message || (approve ? 'Drop approved' : 'Approval removed'))
      await load({ silent: true })
    } catch (e) {
      setErr(e.message || String(e))
    } finally {
      setBusyId(null)
    }
  }

  if (!eventId) return null
  if (loading) return <Loading />
  if (!view) return err ? <Banner type="error" text={err} /> : null

  const tileList = (tiles, withUnlock) =>
    tiles.map((t) => (
      <div key={t.id}>
        <span className="whitespace-nowrap">
          <span className="font-mono text-amber-400">{t.label}</span>{' '}
          <span className="text-slate-300">{t.name}</span>
        </span>
        {withUnlock && (
          <span className="text-xs text-slate-400">
            {' '}
            · {t.unlocked
              ? `team unlocked Level ${t.level + 1} ${formatShortTime(t.unlockedAt) ?? ''}`.trim()
              : `team hasn't unlocked Level ${t.level + 1} yet`}
          </span>
        )}
      </div>
    ))

  const th = 'px-3 py-2'
  const td = 'px-3 py-2 align-top'

  return (
    <div className="sn-card p-4 space-y-4">
      <div>
        <h2 className="sn-section-title">
          Levels: drops that didn&apos;t count
        </h2>
        <p className="text-sm text-slate-400 mt-1">
          A drop only counts for a level once the team has completed the level
          before it, going by the time the drop was approved. If a drop was
          approved too early or in the wrong order, approve it here. It then
          counts as soon as the team has unlocked its level.
        </p>
      </div>
      <Banner type="error" text={err} />
      <Banner type="success" text={msg} />

      {view.blocked.length === 0 ? (
        <p className="text-sm text-slate-400">No drops were blocked by a locked level.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="sn-table w-full text-sm">
            <thead>
              <tr className="text-left">
                <th className={th}>ID</th>
                <th className={th}>Approved</th>
                <th className={th}>Team</th>
                <th className={th}>Submitter</th>
                <th className={th}>Drop</th>
                <th className={th}>Didn&apos;t count for</th>
                <th className={th}>Action</th>
              </tr>
            </thead>
            <tbody>
              {view.blocked.map((r) => (
                <tr key={r.drop.Id} className="hover:bg-sn-hover">
                  <td className={td}>{r.drop.Id}</td>
                  <td className={`${td} whitespace-nowrap`}>{formatDate(r.drop.reviewedDate)}</td>
                  <td className={td}>{r.team ?? <span className="text-rose-400">No team</span>}</td>
                  <td className={td}>{r.drop.submitter ?? '—'}</td>
                  <td className={td}>{r.drop.notes}</td>
                  <td className={td}>{tileList(r.notCounted, true)}</td>
                  <td className={td}>
                    {r.team ? (
                      <button
                        onClick={() => setApproval(r.drop, true)}
                        disabled={busyId === r.drop.Id}
                        className="px-2 py-1 sn-btn sn-btn-emerald text-xs font-bold whitespace-nowrap"
                      >
                        Count it anyway
                      </button>
                    ) : (
                      <span className="text-xs text-slate-500">Add the player to a team first</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {view.approved.length > 0 && (
        <div className="space-y-2">
          <h3 className="sn-card-title">Approved exceptions</h3>
          <div className="overflow-x-auto">
            <table className="sn-table w-full text-sm">
              <thead>
                <tr className="text-left">
                  <th className={th}>ID</th>
                  <th className={th}>Approved</th>
                  <th className={th}>Team</th>
                  <th className={th}>Drop</th>
                  <th className={th}>Status</th>
                  <th className={th}>Action</th>
                </tr>
              </thead>
              <tbody>
                {view.approved.map((r) => (
                  <tr key={r.drop.Id} className="hover:bg-sn-hover">
                    <td className={td}>{r.drop.Id}</td>
                    <td className={`${td} whitespace-nowrap`}>{formatDate(r.drop.reviewedDate)}</td>
                    <td className={td}>{r.team ?? '—'}</td>
                    <td className={td}>{r.drop.notes}</td>
                    <td className={td}>
                      {r.counted.length > 0 && (
                        <div>
                          <span className="text-emerald-400 text-xs font-bold">Counts for</span>
                          {tileList(r.counted, false)}
                        </div>
                      )}
                      {r.waiting.length > 0 && (
                        <div>
                          <span className="text-sn-cyan text-xs font-bold">
                            Counts once the team unlocks the level
                          </span>
                          {tileList(r.waiting, true)}
                        </div>
                      )}
                      {r.counted.length === 0 && r.waiting.length === 0 && (
                        <span className="text-xs text-slate-500">Matches no tile on this board</span>
                      )}
                    </td>
                    <td className={td}>
                      <button
                        onClick={() => setApproval(r.drop, false)}
                        disabled={busyId === r.drop.Id}
                        className="px-2 py-1 sn-btn sn-btn-muted text-xs"
                      >
                        Undo
                      </button>
                    </td>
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

// ---------- WOM TAB ----------
function WomTab({ selectedEventId, refreshEvents }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')

  // quiet: without the loading screen, so the competition above keeps its message
  async function load(quiet = false) {
    if (!quiet) setLoading(true)
    try {
      setData(await womTroubleshoot(selectedEventId))
    } catch (e) {
      setErr(e.message || String(e))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedEventId])

  if (loading) return <Loading />

  const d = data ?? {}

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <h2 className="sn-section-title">
          WiseOldMan
        </h2>
        <button
          onClick={async () => {
            setSyncing(true)
            try {
              const r = await fetchKc({ event_id: selectedEventId })
              setMsg(r.message || 'Synced')
              await load()
            } catch (e) {
              setErr(e.message || String(e))
            } finally {
              setSyncing(false)
            }
          }}
          disabled={syncing}
          className="px-3 py-2 sn-btn text-sm"
        >
          {syncing ? 'Syncing...' : 'Sync KC Now'}
        </button>
      </div>
      <Banner type="error" text={err} />
      <Banner type="success" text={msg} />

      <WomCompetition
        key={selectedEventId}
        eventId={selectedEventId}
        onSaved={() => Promise.all([refreshEvents(), load(true)])}
      />

      {d.error && <p className="text-rose-400 text-sm">{d.error}</p>}

      {d.competition && (
        <div className="grid grid-cols-2 md:grid-cols-3 gap-2 text-sm text-slate-300 sn-card p-4">
          <span>Competition: {d.competition.title} (#{d.competition.id})</span>
          <span>Metric: {d.competition.metric}</span>
          <span>Group: {d.competition.groupId}</span>
          <span>Participants: {d.competition.participantCount}</span>
          <span>Starts: {d.competition.startsAt}</span>
          <span>Ends: {d.competition.endsAt}</span>
        </div>
      )}

      {d.members?.length > 0 && (
        <Card title="Team Members & RSN Match">
          <table className="sn-table w-full text-sm">
            <thead>
              <tr className="text-left">
                <th className="px-2 py-2">Player</th>
                <th className="px-2 py-2">Team</th>
                <th className="px-2 py-2">RSNs</th>
                <th className="px-2 py-2">In WOM</th>
                <th className="px-2 py-2">In DB</th>
              </tr>
            </thead>
            <tbody>
              {d.members.map((m, i) => (
                <tr key={i} className="border-b border-sn-line-soft">
                  <td className="px-2 py-2">{m.displayName}</td>
                  <td className="px-2 py-2">{m.team_name}</td>
                  <td className="px-2 py-2">{m.rsns?.join(', ')}</td>
                  <td className={`px-2 py-2 ${m.matchedWom ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {m.matchedWom ? '✓' : '✗'}
                  </td>
                  <td className={`px-2 py-2 ${m.matchedDb ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {m.matchedDb ? '✓' : '✗'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {d.wom_participants?.length > 0 && (
        <Card title={`WiseOldMan Participants (${d.wom_participants.length})`}>
          <table className="sn-table w-full text-sm">
            <thead>
              <tr className="text-left">
                <th className="px-2 py-2">Username</th>
                <th className="px-2 py-2">Team</th>
                <th className="px-2 py-2 text-right">EHB Gained</th>
              </tr>
            </thead>
            <tbody>
              {d.wom_participants.map((p, i) => (
                <tr key={i} className="border-b border-sn-line-soft">
                  <td className="px-2 py-2">{p.username}</td>
                  <td className="px-2 py-2">{p.teamName}</td>
                  <td className="px-2 py-2 text-right">{p.ehbGained}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {d.db_kc?.length > 0 && (
        <Card title={`DB KC (synced from WOM) (${d.db_kc.length} rows)`}>
          <div className="max-h-96 overflow-y-auto">
            <table className="sn-table w-full text-sm">
              <thead>
                <tr className="text-left">
                  <th className="px-2 py-2">RSN</th>
                  <th className="px-2 py-2 text-right">Total KC</th>
                  <th className="px-2 py-2">Bosses</th>
                </tr>
              </thead>
              <tbody>
                {d.db_kc.map((row, i) => (
                  <tr key={i} className="border-b border-sn-line-soft">
                    <td className="px-2 py-2">{row.RSN}</td>
                    <td className="px-2 py-2 text-right">{row.totalKc}</td>
                    <td className="px-2 py-2 text-xs text-slate-400">
                      {Object.entries(row.bosses || {})
                        .map(([boss, kc]) => `${boss}: ${kc}`)
                        .join(', ')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {d.boss_metrics?.length > 0 && (
        <Card title={`Boss Mapping & KC (${d.boss_metrics.length})`}>
          <table className="sn-table w-full text-sm">
            <thead>
              <tr className="text-left">
                <th className="px-2 py-2">WOM Metric</th>
                <th className="px-2 py-2">Boss Name</th>
                <th className="px-2 py-2 text-right">KC</th>
                <th className="px-2 py-2">Tile</th>
              </tr>
            </thead>
            <tbody>
              {[...d.boss_metrics]
                .sort((a, b) => (b.total_kc ?? 0) - (a.total_kc ?? 0))
                .map((b, i) => (
                <tr key={i} className="border-b border-sn-line-soft">
                  <td className="px-2 py-2">{b.metric}</td>
                  <td className="px-2 py-2">
                    {b.mapped ? b.boss_name : <span className="text-rose-400">⚠ Unmapped</span>}
                  </td>
                  <td className="px-2 py-2 text-right">{b.total_kc}</td>
                  <td className="px-2 py-2">
                    {b.on_tile ? (
                      <span className="text-amber-400 font-mono">{b.tiles}</span>
                    ) : (
                      <span className="text-rose-400">⚠ No tile</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  )
}

function Card({ title, children }) {
  return (
    <div className="sn-card p-4">
      <h3 className="sn-card-title mb-2">{title}</h3>
      {children}
    </div>
  )
}
