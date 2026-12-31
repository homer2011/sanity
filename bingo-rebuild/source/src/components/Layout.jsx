import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useEvent } from '../context/EventContext.jsx'
import { NEW_LOOK } from '../lib/site.js'
import NewLayout from './NewLayout.jsx'

const NAV_LINKS = [
  ['/', 'Overview'],
  ['/drops', 'Drop Log'],
  ['/board', 'Board'],
  ['/stats', 'Stats'],
  ['/teams', 'Teams'],
  ['/draft', 'Draft'],
  ['/rules', 'Rules'],
  ['/info', 'Info'],
  ['/builder', 'Builder'],
]

// The hexagon mark of the main Sanity site.
function BrandMark() {
  return (
    <span className="sn-brand-mark">
      <svg className="sn-i" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 2.5 20.5 7.25v9.5L12 21.5 3.5 16.75v-9.5z" />
        <path d="M12 8.5 15.5 12 12 15.5 8.5 12z" fill="currentColor" />
      </svg>
    </span>
  )
}

export default function Layout() {
  return NEW_LOOK ? <NewLayout links={NAV_LINKS} /> : <OldLayout />
}

function OldLayout() {
  const { events, selectedEventId, setSelectedEventId } = useEvent()
  const [menuOpen, setMenuOpen] = useState(false)
  const location = useLocation()

  // Close the mobile menu after navigating.
  useEffect(() => {
    setMenuOpen(false)
  }, [location.pathname])

  return (
    <div className="min-h-screen flex flex-col">
      <header className={`sn-header ${menuOpen ? 'is-menu-open' : ''}`}>
        <div className="sn-nav-inner container mx-auto px-4">
          <Link to="/" className="sn-brand" aria-label="Sanity Bingo home">
            <BrandMark />
            <span className="sn-brand-text">SANITY</span>
            <span className="sn-brand-sub">BINGO</span>
          </Link>

          <nav id="siteNav" className="sn-nav" aria-label="Main">
            {NAV_LINKS.map(([to, label]) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive }) => `sn-nav-link ${isActive ? 'is-active' : ''}`}
              >
                {label}
              </NavLink>
            ))}
          </nav>

          <div className="sn-header-tools">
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
            <button
              type="button"
              className="sn-icon-btn sn-menu-btn"
              aria-expanded={menuOpen}
              aria-controls="siteNav"
              aria-label="Menu"
              onClick={() => setMenuOpen((o) => !o)}
            >
              <svg className="sn-i" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-grow container mx-auto px-4 py-8">
        <Outlet />
      </main>

      <footer className="sn-footer">
        <div className="sn-footer-inner container mx-auto px-4">
          <span className="sn-footer-brand">
            <BrandMark />
            SANITY
          </span>
          <p>&copy; {new Date().getFullYear()} Sanity OSRS clan</p>
        </div>
      </footer>
    </div>
  )
}
