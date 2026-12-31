import { useEffect, useMemo, useState } from 'react'
import { buildSources, findPages, hasItem, loadCollectionLog, setItems } from '../lib/clog.js'

// Checklist of a boss's unique items. `text` is the tile's comma-separated item
// list, which can also be typed in by hand, so items that aren't here stay in it.
export default function ItemPicker({ boss, showPoints, bossItems, text, onChange }) {
  const [pages, setPages] = useState(null) // null = still loading
  const [failed, setFailed] = useState(false)
  const [added, setAdded] = useState([]) // bosses the user added, by name

  useEffect(() => {
    let open = true
    loadCollectionLog()
      .then((p) => open && setPages(p))
      .catch(() => {
        if (!open) return
        setPages([])
        setFailed(true)
      })
    return () => {
      open = false
    }
  }, [])

  const sources = useMemo(() => buildSources(pages || [], bossItems), [pages, bossItems])
  const own = findPages(sources, boss)
  const shown = [...own, ...sources.filter((s) => added.includes(s.name) && !own.includes(s))]
  const groups = [...new Set(sources.map((s) => s.group))]

  if (!pages) return <p className="text-sm text-slate-400">Loading the unique items…</p>
  return (
    <div className="space-y-3">
      {failed && (
        <p className="text-sm text-amber-300">
          Could not reach the OSRS wiki, so this only has the items from Items &amp; EHB.
        </p>
      )}
      {shown.map((source) => {
        const names = source.items.map((i) => i.name)
        return (
          <fieldset key={source.name} className="bg-sn-inset border border-sn-line rounded-lg p-3">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-sm font-bold text-slate-100">{source.name}</span>
              <span className="flex gap-3 text-xs">
                <button
                  type="button"
                  className="text-sn-cyan hover:underline"
                  onClick={() => onChange(setItems(text, names, true))}
                >
                  All
                </button>
                <button
                  type="button"
                  className="text-sn-cyan hover:underline"
                  onClick={() => onChange(setItems(text, names, false))}
                >
                  None
                </button>
              </span>
            </div>
            <div className="grid sm:grid-cols-2 gap-x-4 gap-y-1">
              {source.items.map((item) => (
                <label key={item.name} className="flex items-start gap-2 text-sm text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={hasItem(text, item.name)}
                    onChange={(e) => onChange(setItems(text, [item.name], e.target.checked))}
                  />
                  <span>
                    {item.name}
                    {showPoints && (
                      <span className={item.points ? 'text-slate-400' : 'text-amber-300'}>
                        {item.points ? ` (${item.points})` : ' (no points set)'}
                      </span>
                    )}
                    {!item.onLog && !failed && (
                      <span
                        className="text-slate-500"
                        title="From Items & EHB, and not in the collection log under this name. Check the spelling if it should be."
                      >
                        {' '}
                        · own list
                      </span>
                    )}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )
      })}
      <select
        aria-label="Show the items of another boss"
        value=""
        onChange={(e) => setAdded([...added, e.target.value])}
        className="w-full p-2 sn-field text-white text-sm"
      >
        <option value="">
          {shown.length ? '+ Show the items of another boss…' : 'Choose a boss to see its unique items…'}
        </option>
        {groups.map((group) => (
          <optgroup key={group} label={group}>
            {sources
              .filter((s) => s.group === group && !shown.includes(s))
              .map((s) => (
                <option key={s.name} value={s.name}>
                  {s.name}
                </option>
              ))}
          </optgroup>
        ))}
      </select>
    </div>
  )
}
