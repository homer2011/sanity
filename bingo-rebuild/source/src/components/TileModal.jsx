// The tile pop-up shared by the team page and the Overview: the tile's details,
// one team's progress on it, its items, the drops that counted and, on Levels boards,
// the drops that did not count yet.
import { useEffect } from 'react'
import { proofLink } from '../lib/bingo.js'
import { levelStatus } from '../lib/levels.js'
import TileItems from './TileItems.jsx'

export default function TileModal({ tile, teamName, teamId, progress, teamDrops, tileItems, levelState, onClose }) {
  // Close with the Escape key.
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const selectedId = tile.tile_id ?? tile.id
  const selectedLevel = levelState ? levelState.levelOf[selectedId] : null
  const levelStat = selectedLevel != null ? levelStatus(levelState, teamId, selectedLevel) : null
  const notCountedDrops = levelState
    ? (teamDrops || [])
        .map((d) => ({ d, info: levelState.dropInfo[d.Id] }))
        .filter(
          ({ info }) =>
            info && (info.notCounted.has(selectedId) || info.waiting.has(selectedId)),
        )
    : []

  return (
    <div
      className="fixed inset-0 bg-black/70 backdrop-blur-sm flex justify-center items-center z-50 p-4"
      onClick={() => onClose()}
    >
      <div
        className="sn-card sn-modal p-8 w-full max-w-2xl max-h-[85vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between">
          <div>
            <h2 className="sn-section-title">
              Tile: {tile.text}
            </h2>
            <p className="text-slate-400 text-sm mt-1">
              {tile.sub_text}
            </p>
          </div>
          <button
            onClick={() => onClose()}
            className="text-slate-400 hover:text-white text-2xl leading-none"
          >
            ×
          </button>
        </div>

        {levelStat === 'locked' && (
          <div className="mt-4 rounded-md border border-sn-line bg-sn-inset px-4 py-3 text-sm text-slate-300">
            🔒 {teamName || 'This team'} can&apos;t score on Level{' '}
            {selectedLevel + 1} yet. Drops for this tile only count after the team
            completes Level {selectedLevel}.
          </div>
        )}

        <div className="sn-subcard grid grid-cols-3 gap-4 my-6 p-4 text-center">
          <div>
            <div className="sn-label mb-1">Type</div>
            <div className="font-bold">{tile.tileType}</div>
          </div>
          <div>
            <div className="sn-label mb-1">Requirement</div>
            <div className="font-bold">{tile.dropOrPointReq}</div>
          </div>
          <div>
            <div className="sn-label mb-1">Points</div>
            <div className="font-bold text-amber-400">
              {tile.points}
            </div>
          </div>
        </div>

        {(() => {
          const p = progress[tile.tile_id ?? tile.id]
          const got = p ? p.raw : 0
          const total = Number(tile.dropOrPointReq) || 1
          const pct = Math.min(100, (got / total) * 100)
          return (
            <div className="mb-6">
              <div className="flex justify-between text-sm mb-1">
                <span className="text-slate-400">Progress</span>
                <span className="text-slate-200">
                  {got} / {total}
                </span>
              </div>
              <div className="sn-progress h-3">
                <div className="sn-progress-fill" style={{ width: `${pct}%` }} />
              </div>
            </div>
          )
        })()}

        <div className="mb-6">
          <TileItems
            items={tileItems.filter((ti) => ti.tileId === selectedId).map((ti) => ti.dropName)}
          />
        </div>

        <h3 className="sn-card-title mb-3">
          Drops Received
        </h3>
        {(() => {
          const td = (progress[tile.tile_id ?? tile.id]?.drops) ?? []
          if (td.length === 0) {
            return (
              <p className="text-slate-400 text-sm">
                No drops received yet for this tile.
              </p>
            )
          }
          return (
            <div className="overflow-x-auto">
              <table className="sn-table w-full text-sm">
                <thead>
                  <tr className="text-left">
                    <th className="px-2 py-2">Drop ID</th>
                    <th className="px-2 py-2">Date</th>
                    <th className="px-2 py-2">Submitter</th>
                    <th className="px-2 py-2">Drop</th>
                    <th className="px-2 py-2 text-right">Value</th>
                    <th className="px-2 py-2">Image</th>
                  </tr>
                </thead>
                <tbody>
                  {td.map((d) => (
                    <tr key={d.Id} className="border-b border-sn-line-soft">
                      <td className="px-2 py-2">{d.Id}</td>
                      <td className="px-2 py-2">
                        {d.reviewedDate
                          ? new Date(d.reviewedDate).toLocaleDateString()
                          : '—'}
                      </td>
                      <td className="px-2 py-2">{d.submitter}</td>
                      <td className="px-2 py-2">{d.notes}</td>
                      <td className="px-2 py-2 text-right">{d.value}</td>
                      <td className="px-2 py-2">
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
            </div>
          )
        })()}

        {notCountedDrops.length > 0 && (
          <div className="mt-6">
            <h3 className="sn-card-title mb-1">Not counted</h3>
            <p className="text-xs text-slate-400 mb-3">
              Approved before {teamName || 'the team'} had unlocked Level{' '}
              {selectedLevel + 1}. An admin can still count a drop that was
              approved too early (Builder → Drop Bingo).
            </p>
            <div className="overflow-x-auto">
              <table className="sn-table w-full text-sm">
                <thead>
                  <tr className="text-left">
                    <th className="px-2 py-2">Drop ID</th>
                    <th className="px-2 py-2">Approved</th>
                    <th className="px-2 py-2">Submitter</th>
                    <th className="px-2 py-2">Drop</th>
                    <th className="px-2 py-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {notCountedDrops.map(({ d, info }) => (
                    <tr key={d.Id} className="border-b border-sn-line-soft text-slate-400">
                      <td className="px-2 py-2">{d.Id}</td>
                      <td className="px-2 py-2">
                        {d.reviewedDate
                          ? new Date(d.reviewedDate).toLocaleString()
                          : '—'}
                      </td>
                      <td className="px-2 py-2">{d.submitter}</td>
                      <td className="px-2 py-2">{d.notes}</td>
                      <td className="px-2 py-2 text-xs">
                        {info.waiting.has(selectedId)
                          ? 'Approved by an admin: counts once this level is unlocked'
                          : 'Level was still locked'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
