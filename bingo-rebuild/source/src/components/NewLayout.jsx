import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useEvent } from '../context/EventContext.jsx'
import { mainSite } from '../lib/site.js'

// The menu of the new main site (website-new/index.html). Keep the two the same.
// "Bingo" comes after Events and is this site itself.
const MENU = [
  ['members', 'Members'],
  ['diary', 'Diary'],
  ['leaderboards', 'Leaderboards'],
]
const CLAN = [
  ['clan/ranks', 'Ranks'],
  ['clan/staff', 'Staff'],
  ['clan/drops', 'Drop log'],
  ['clan/pbs', 'PB log'],
  ['clan/points', 'Points log'],
  ['clan/changes', 'Rank changes'],
  ['clan/audit', 'Audit log'],
  ['clan/checklist', 'Checklist'],
  ['clan/compare', 'Compare members'],
]

export default function NewLayout({ links }) {
  const { events, selectedEventId, setSelectedEventId } = useEvent()
  const [menuOpen, setMenuOpen] = useState(false)
  const [clanOpen, setClanOpen] = useState(false)
  const clan = useRef(null)
  const location = useLocation()

  useEffect(() => {
    setMenuOpen(false)
    setClanOpen(false)
  }, [location.pathname])

  useEffect(() => {
    const close = (e) => {
      if (e.key === 'Escape' || (e.type === 'click' && !clan.current?.contains(e.target))) setClanOpen(false)
    }
    document.addEventListener('click', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('click', close)
      document.removeEventListener('keydown', close)
    }
  }, [])

  return (
    <div className="min-h-screen flex flex-col">
      <header className="nl-top">
        <div className="nl-wrap nl-top-in">
          <a className="nl-brand" href={mainSite('home')} aria-label="Sanity home">
            SANITY
          </a>
          <button
            type="button"
            className="nl-burger"
            aria-expanded={menuOpen}
            aria-controls="nl-menu"
            onClick={() => setMenuOpen((o) => !o)}
          >
            Menu
          </button>
          <nav id="nl-menu" className={`nl-menu ${menuOpen ? 'is-open' : ''}`} aria-label="Main">
            <a href={mainSite('events')}>Events</a>
            <Link to="/" className="is-here">
              Bingo
            </Link>
            {MENU.map(([page, label]) => (
              <a key={page} href={mainSite(page)}>
                {label}
              </a>
            ))}
            <div className="nl-clan" ref={clan}>
              <button type="button" aria-expanded={clanOpen} onClick={() => setClanOpen((o) => !o)}>
                Clan{' '}
                <svg viewBox="0 0 10 6" width="10" aria-hidden="true">
                  <path d="m1 1 4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" />
                </svg>
              </button>
              {clanOpen && (
                <div className="nl-clan-menu">
                  {CLAN.map(([page, label]) => (
                    <a key={page} href={mainSite(page)}>
                      {label}
                    </a>
                  ))}
                </div>
              )}
            </div>
          </nav>
        </div>
      </header>

      <div className="nl-event">
        <div className="nl-wrap nl-event-in">
          <select
            value={selectedEventId || ''}
            onChange={(e) => setSelectedEventId(parseInt(e.target.value, 10) || null)}
            className="sn-select"
            aria-label="Bingo event"
          >
            {events.map((event) => (
              <option key={event.id} value={event.id}>
                {event.name}
              </option>
            ))}
          </select>
          <nav className="nl-tabs" aria-label="Bingo">
            {links.map(([to, label]) => (
              <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => (isActive ? 'is-here' : '')}>
                {label}
              </NavLink>
            ))}
          </nav>
          {selectedEventId && (
            <a className="nl-back" href={mainSite(`event/${selectedEventId}`)}>
              Event page
            </a>
          )}
        </div>
      </div>

      <main className="nl-wrap flex-grow py-8">
        <Outlet />
      </main>

      <footer className="nl-wrap nl-foot">&copy; {new Date().getFullYear()} Sanity OSRS clan</footer>
    </div>
  )
}
