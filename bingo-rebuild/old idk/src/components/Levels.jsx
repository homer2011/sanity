// Shared bits for showing Levels boards (see lib/levels.js).
import { formatShortTime } from '../lib/levels.js'

// The tiles of a level nobody has reached yet: a question mark for every tile, so
// the size of the level is visible but not what is on it. row: from levelRows().
export function SecretTiles({ row, level, mini = false }) {
  const round = mini ? 'rounded-md' : 'rounded-xl'
  return (
    <div
      role="img"
      aria-label={`Level ${level + 1}: not revealed yet`}
      title={`Level ${level + 1}: not revealed yet`}
      className={`sn-secret-row grid ${mini ? 'gap-1' : 'gap-2'}`}
      style={{ gridTemplateColumns: `repeat(${row.length}, minmax(0, 1fr))` }}
    >
      {row.map((tile, c) =>
        tile ? (
          <div key={c} className={`sn-tile sn-secret aspect-square border ${round}`}>
            <span>?</span>
          </div>
        ) : (
          <div
            key={c}
            className={`aspect-square border border-dashed ${round} ${
              mini ? 'border-sn-line' : 'border-sn-line-strong'
            }`}
          />
        ),
      )}
    </div>
  )
}

// A level nobody has reached yet, with its heading.
export function HiddenLevel({ level, row }) {
  return (
    <div>
      <LevelHeading level={level} status="hidden" />
      <SecretTiles row={row} level={level} />
    </div>
  )
}

const CHIP_STYLES = {
  done: 'sn-chip-cyan',
  current: 'sn-chip-gold',
  locked: 'sn-chip-muted',
  hidden: 'sn-chip-muted',
  open: 'sn-chip-muted',
}

// "Level 2" heading with a status chip. status: 'done' | 'current' | 'locked'
// (for one team), 'hidden' (no team has reached it), or 'open' on the shared board.
export function LevelHeading({ level, status, completedAt, children }) {
  const when = formatShortTime(completedAt)
  const label =
    status === 'done'
      ? `✓ Completed${when ? ` · ${when}` : ''}`
      : status === 'current'
        ? 'Current level'
        : status === 'locked'
          ? `🔒 Finish Level ${level} first`
          : status === 'hidden'
            ? `🔒 Revealed when ${level ? `a team completes Level ${level}` : 'the bingo starts'}`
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
