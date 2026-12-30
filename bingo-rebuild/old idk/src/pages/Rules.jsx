import { useEffect, useState } from 'react'
import { getRules } from '../api.js'
import { useEvent } from '../context/EventContext.jsx'
import { Loading, ErrorBox } from '../components/Status.jsx'
import RulesText from '../components/RulesText.jsx'

const time = (value) =>
  new Date(value).toLocaleString([], {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  })

export default function Rules() {
  const { selectedEventId, events } = useEvent()
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    let active = true
    setData(null)
    setError(null)
    if (!selectedEventId) return undefined
    getRules(selectedEventId)
      .then((r) => active && setData(r))
      .catch((e) => active && setError(e.message || String(e)))
    return () => {
      active = false
    }
  }, [selectedEventId])

  if (error) return <ErrorBox message={error} />
  if (!data) return <Loading />
  const event = events.find((e) => e.id === selectedEventId)

  return (
    <div className="max-w-4xl mx-auto">
      <h1 className="sn-page-title mb-3">Rules</h1>
      <p className="text-slate-400 mb-6">
        {event?.name}
        {event?.start_date && event?.end_date && (
          <>
            <br />
            {time(event.start_date)} until {time(event.end_date)}, your time
          </>
        )}
      </p>
      <div className="sn-card p-6">
        {data.rules ? (
          <RulesText text={data.rules} contents />
        ) : (
          <p className="text-slate-300">The rules of this bingo are not written yet.</p>
        )}
      </div>
      {data.rules && data.saved_at && (
        <p className="mt-3 text-sm text-slate-400">Last changed {time(data.saved_at)}</p>
      )}
    </div>
  )
}
