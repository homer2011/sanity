// Shared bits for showing Levels boards (see lib/levels.js).
import { formatShortTime } from '../lib/levels.js'

// A level nobody has reached yet: a slim placeholder instead of its tiles, so
// the number of levels is visible but not what is on them.
export function HiddenLevel({ level, compact = false }) {
  return (
    <div
      className={`flex items-center gap-3 rounded-xl border border-dashed border-sn-line-strong bg-sn-inset text-slate-400 ${
        compact ? 'px-3 py-2 text-xs' : 'px-4 py-3 text-sm'
      }`}
    >
      <span aria-hidden="true">🔒</span>
      <span className="font-display font-semibold text-slate-200">Level {level + 1}</span>
      <span>{level ? `Revealed when a team completes Level ${level}` : 'Revealed when the bingo starts'}</span>
    </div>
  )
}

const CHIP_STYLES = {
  done: 'sn-chip-cyan',
  current: 'sn-chip-gold',
  locked: 'sn-chip-muted',
  open: 'sn-chip-muted',
}

// "Level 2" heading with a status chip. status: 'done' | 'current' | 'locked'
// (for one team), or 'open' on the shared board.
export function LevelHeading({ level, status, completedAt, children }) {
  const when = formatShortTime(completedAt)
  const label =
    status === 'done'
      ? `✓ Completed${when ? ` · ${when}` : ''}`
      : status === 'current'
        ? 'Current level'
        : status === 'locked'
          ? `🔒 Finish Level ${level} first`
          : null
  return (
    <div className="flex items-center justify-between gap-3 flex-wrap mb-2">
      <span className="sn-section-title text-base">Level {level + 1}</span>
      <div className="flex items-center gap-2 flex-wrap justify-end">
        {children}
        {label && (
          <span
            className={`sn-chip normal-case tracking-normal ${CHIP_STYLES[status] || CHIP_STYLES.open}`}
          >
            {label}
          </span>
        )}
      </div>
    </div>
  )
}
