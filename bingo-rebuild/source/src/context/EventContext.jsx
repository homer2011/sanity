import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react'
import { getBossNames, getEvents } from '../api.js'
import { setBossNames } from '../lib/bossNames.js'

const EventContext = createContext({
  events: [],
  selectedEventId: null,
  setSelectedEventId: () => {},
  selectedEvent: undefined,
  loading: true,
  refreshEvents: async () => [],
})

export function EventProvider({ children }) {
  const [events, setEvents] = useState([])
  const [selectedEventId, setSelectedEventId] = useState(null)
  const [loading, setLoading] = useState(true)
  const linkedEvent = useRef(new URLSearchParams(window.location.search).get('event'))

  const refreshEvents = useCallback(async () => {
    const list = await getEvents()
    setEvents(list)
    return list
  }, [])

  // Load events on mount and default-select the most recent by start_date.
  useEffect(() => {
    // The linked boss names come first, because every page needs them to add up kills
    const names = getBossNames().then(setBossNames).catch(() => {})
    names.then(refreshEvents).then((list) => {
      if (list.length > 0) {
        const latest = list.reduce((a, b) =>
          new Date(a.start_date) > new Date(b.start_date) ? a : b,
        )
        setSelectedEventId(latest.id)
      }
      setLoading(false)
    })
  }, [refreshEvents])

  // Persist selection.
  useEffect(() => {
    if (selectedEventId != null) {
      localStorage.setItem('bingo_selected_event', String(selectedEventId))
    }
  }, [selectedEventId])

  // Restore selection once events are loaded. A link with ?event=ID (the main
  // site's live banner) goes before the bingo that was looked at last time.
  useEffect(() => {
    const stored = linkedEvent.current ?? localStorage.getItem('bingo_selected_event')
    if (stored && events.length > 0) {
      const id = parseInt(stored, 10)
      if (events.some((e) => e.id === id)) {
        setSelectedEventId(id)
      }
      if (events.length > 0) linkedEvent.current = null
    }
  }, [events])

  const selectedEvent = events.find((e) => e.id === selectedEventId)

  return (
    <EventContext.Provider
      value={{
        events,
        selectedEventId,
        setSelectedEventId,
        selectedEvent,
        loading,
        refreshEvents,
      }}
    >
      {children}
    </EventContext.Provider>
  )
}

export function useEvent() {
  return useContext(EventContext)
}
