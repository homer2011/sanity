import { useEffect, useMemo, useState } from 'react'
import { getBossItems, getBossEhb } from '../api.js'
import { useEvent } from '../context/EventContext.jsx'
import { Loading, ErrorBox, Empty } from '../components/Status.jsx'

export default function Info() {
  const { selectedEventId } = useEvent()
  const [items, setItems] = useState([])
  const [ehb, setEhb] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [itemQuery, setItemQuery] = useState('')
  const [ehbQuery, setEhbQuery] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    Promise.all([getBossItems(selectedEventId), getBossEhb(selectedEventId)])
      .then(([i, e]) => {
        if (!active) return
        setItems(i)
        setEhb(e)
      })
      .catch((err) => active && setError(err.message || String(err)))
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [selectedEventId])

  const sortedEhb = useMemo(
    () => [...ehb].sort((a, b) => (a.boss ?? '').localeCompare(b.boss ?? '')),
    [ehb],
  )

  const filteredItems = useMemo(() => {
    const q = itemQuery.trim().toLowerCase()
    if (!q) return items
    return items.filter((it) =>
      [it.bossName, it.item].filter(Boolean).join(' ').toLowerCase().includes(q),
    )
  }, [items, itemQuery])

  const filteredEhb = useMemo(() => {
    const q = ehbQuery.trim().toLowerCase()
    if (!q) return sortedEhb
    return sortedEhb.filter((e) =>
      (e.boss ?? '').toLowerCase().includes(q),
    )
  }, [sortedEhb, ehbQuery])

  if (loading) return <Loading />
  if (error) return <ErrorBox message={error} />

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
      <div className="sn-card p-6">
        <h1 className="sn-page-title mb-2 text-center">
          Item Point Values
        </h1>
        <p className="text-sm text-slate-400 mb-4 text-center">
          These item values are used for point type tiles
        </p>
        <input
          type="text"
          value={itemQuery}
          onChange={(e) => setItemQuery(e.target.value)}
          placeholder="Search items or bosses..."
          className="w-full p-2 mb-4 sn-field"
        />
        {filteredItems.length === 0 ? (
          <Empty message="No item values found." />
        ) : (
          <div className="overflow-x-auto">
            <table className="sn-table w-full text-sm">
              <thead>
                <tr className="text-left">
                  <th className="px-4 py-3">Boss</th>
                  <th className="px-4 py-3">Item</th>
                  <th className="px-4 py-3 text-right">Points</th>
                </tr>
              </thead>
              <tbody>
                {filteredItems.map((it) => (
                  <tr
                    key={it.id ?? `${it.bossName}-${it.item}`}
                    className="hover:bg-sn-hover"
                  >
                    <td className="px-4 py-3">{it.bossName}</td>
                    <td className="px-4 py-3">{it.item}</td>
                    <td className="px-4 py-3 text-right text-amber-400 font-semibold">
                      {it.itemPoints}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="sn-card p-6">
        <h1 className="sn-page-title mb-6 text-center">
          Boss EHB Rates
        </h1>
        <input
          type="text"
          value={ehbQuery}
          onChange={(e) => setEhbQuery(e.target.value)}
          placeholder="Search bosses..."
          className="w-full p-2 mb-4 sn-field"
        />
        {filteredEhb.length === 0 ? (
          <Empty message="No EHB rates found." />
        ) : (
          <div className="overflow-x-auto">
            <table className="sn-table w-full text-sm">
              <thead>
                <tr className="text-left">
                  <th className="px-4 py-3">Boss</th>
                  <th className="px-4 py-3 text-right">EHB/hr</th>
                </tr>
              </thead>
              <tbody>
                {filteredEhb.map((e, i) => (
                  <tr
                    key={`${e.boss}-${i}`}
                    className="hover:bg-sn-hover"
                  >
                    <td className="px-4 py-3">{e.boss}</td>
                    <td className="px-4 py-3 text-right">
                      {Number(e.ehb).toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
