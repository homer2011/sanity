import { useEffect, useState } from 'react'
import { saveTeamIcon } from '../api.js'
import { CLAN_ICONS, clanIconUrl } from '../lib/clanIcons.js'
import {
  PARTYHAT_COLOURS, fits, flag, fromBase64, partyhat, readPixels, shrink, toBase64, toUrl,
} from '../lib/teamIcons.js'

const KINDS = ['Flag', 'Partyhat', 'Clan icon', 'Own image']

/** A picture of a few pixels, twice as big and without blur */
function Pixels({ src, alt = '' }) {
  return (
    <img
      src={src}
      alt={alt}
      style={{ imageRendering: 'pixelated' }}
      onLoad={(e) => {
        e.currentTarget.style.width = `${e.currentTarget.naturalWidth * 2}px`
      }}
    />
  )
}

/** How it looks on the two kinds of chat box in the game */
function InChat({ src, name }) {
  return (
    <span className="inline-flex rounded overflow-hidden border border-sn-line text-sm font-semibold">
      {[
        ['#cbba95', '#000000'],
        ['#2b2620', '#ffffff'],
      ].map(([background, color]) => (
        <span key={background} className="flex items-center gap-1.5 px-3 py-1.5" style={{ background, color }}>
          <Pixels src={src} />
          {name}: gz
        </span>
      ))}
    </span>
  )
}

/** The team's icon in the game's chat, with a button to choose another. `icon` is a PNG as base64, or undefined. */
export default function TeamIcon({ team, colour, icon, onSaved }) {
  const [open, setOpen] = useState(false)
  const current = icon ? fromBase64(icon) : toUrl(flag(colour))
  return (
    <div className="flex items-center gap-3 flex-wrap">
      <InChat src={current} name={team.captain_name ?? 'Player'} />
      <button type="button" className="px-3 py-2 sn-btn text-sm" onClick={() => setOpen(true)}>
        Choose chat icon
      </button>
      {open && (
        <Picker
          team={team}
          colour={colour}
          current={current}
          hasIcon={Boolean(icon)}
          onClose={() => setOpen(false)}
          onSaved={(saved) => {
            setOpen(false)
            onSaved(saved)
          }}
        />
      )}
    </div>
  )
}

function Picker({ team, colour, current, hasIcon, onClose, onSaved }) {
  const [kind, setKind] = useState(hasIcon ? null : 'Flag') // null = keep what it is
  const [hatColour, setHatColour] = useState(PARTYHAT_COLOURS.Blue)
  const [clanIcon, setClanIcon] = useState(null) // { name, image }
  const [own, setOwn] = useState(null) // the pixels of the uploaded picture
  const [withEdge, setWithEdge] = useState(true)
  const [search, setSearch] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const close = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [onClose])

  const image =
    kind === null ? null
    : kind === 'Flag' ? flag(colour)
    : kind === 'Partyhat' ? partyhat(hatColour)
    : kind === 'Clan icon' ? clanIcon?.image
    : own && shrink(own, withEdge)

  async function chooseClanIcon(name, picture) {
    try {
      setErr('')
      setClanIcon({ name, image: shrink(await readPixels(picture), false) })
    } catch {
      setErr(`Could not read the ${name} icon from the OSRS wiki. Try again in a moment.`)
    }
  }

  async function chooseFile(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      setErr('')
      const pixels = await readPixels(file)
      if (!shrink(pixels, false)) throw new Error('empty')
      setOwn(pixels)
      setWithEdge(!fits(pixels)) // made for the chat already
    } catch {
      setOwn(null)
      setErr('This picture could not be read. Use a PNG, JPG, GIF or WebP that is not empty.')
    }
  }

  async function save() {
    setErr('')
    setBusy(true)
    try {
      const icon = kind === 'Flag' ? null : toBase64(image)
      await saveTeamIcon({ team_id: team.id, icon })
      onSaved(icon)
    } catch (e) {
      setErr(e.message || String(e))
      setBusy(false)
    }
  }

  const found = CLAN_ICONS.filter((name) => name.toLowerCase().includes(search.trim().toLowerCase()))
  const picked = (on) => (on ? 'ring-2 ring-sn-cyan' : 'hover:bg-white/10')

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex justify-center items-center z-50 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Chat icon of ${team.name}`}
        className="sn-card sn-modal p-6 w-full max-w-2xl max-h-[85vh] overflow-y-auto space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div>
          <h2 className="sn-section-title">Chat icon of {team.name}</h2>
          <p className="text-sm text-slate-400 mt-1">
            Members with the plugin see it next to the rank of everybody on this team, in the clan chat and the
            clan&apos;s member list. From an hour before the bingo until it ends.
          </p>
        </div>

        <div className="flex gap-2 flex-wrap">
          {KINDS.map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={kind === k}
              className={`sn-tab ${kind === k ? 'is-active' : ''}`}
              onClick={() => {
                setKind(k)
                setErr('')
              }}
            >
              {k}
            </button>
          ))}
        </div>

        {kind === 'Flag' && <p className="text-sm text-slate-300">A flag in the colour this team has on the website.</p>}

        {kind === 'Partyhat' && (
          <div className="flex gap-2 flex-wrap items-center">
            {Object.entries(PARTYHAT_COLOURS).map(([name, value]) => (
              <button
                key={name}
                type="button"
                title={name}
                aria-pressed={hatColour === value}
                className={`p-2 rounded bg-sn-inset ${picked(hatColour === value)}`}
                onClick={() => setHatColour(value)}
              >
                <Pixels src={toUrl(partyhat(value))} alt={name} />
              </button>
            ))}
            <label className="flex items-center gap-2 text-sm text-slate-300">
              Another colour
              <input type="color" value={hatColour} onChange={(e) => setHatColour(e.target.value)} />
            </label>
          </div>
        )}

        {kind === 'Clan icon' && (
          <div className="space-y-2">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search, for example skulled or dragon"
              aria-label="Search a clan icon"
              className="w-full p-2 sn-field text-white text-sm"
            />
            <div className="flex flex-wrap gap-1 max-h-60 overflow-y-auto p-1">
              {found.map((name) => (
                <button
                  key={name}
                  type="button"
                  title={name}
                  aria-pressed={clanIcon?.name === name}
                  className={`p-2 rounded bg-sn-inset ${picked(clanIcon?.name === name)}`}
                  onClick={(e) => chooseClanIcon(name, e.currentTarget.querySelector('img'))}
                >
                  <img
                    src={clanIconUrl(name)}
                    alt={name}
                    crossOrigin="anonymous"
                    loading="lazy"
                    width="26"
                    height="26"
                    style={{ imageRendering: 'pixelated' }}
                  />
                </button>
              ))}
              {!found.length && <p className="text-sm text-slate-400">No clan icon has that name.</p>}
            </div>
          </div>
        )}

        {kind === 'Own image' && (
          <div className="space-y-2">
            <p className="text-sm text-slate-300">
              It is made to fit in 19 by 13 pixels. A simple shape on a see-through background works best, and a
              detailed logo becomes a blur.
            </p>
            <div className="flex items-center gap-4 flex-wrap">
              <label className="px-3 py-2 sn-btn text-sm cursor-pointer">
                Choose a picture
                <input type="file" accept="image/png,image/jpeg,image/gif,image/webp" className="sr-only" onChange={chooseFile} />
              </label>
              <label className="flex items-center gap-2 text-sm text-slate-300">
                <input type="checkbox" checked={withEdge} onChange={(e) => setWithEdge(e.target.checked)} />
                Dark edge around it
              </label>
            </div>
          </div>
        )}

        <div className="min-h-[42px] flex items-center">
          {image || kind === null ? (
            <InChat src={image ? toUrl(image) : current} name={team.captain_name ?? 'Player'} />
          ) : (
            <span className="text-sm text-slate-400">{kind === 'Own image' ? 'No picture chosen yet.' : 'No icon chosen yet.'}</span>
          )}
        </div>
        {err && <p role="alert" className="text-rose-400 text-sm">{err}</p>}

        <div className="flex gap-2">
          <button type="button" className="px-3 py-2 sn-btn sn-btn-emerald text-sm" disabled={!image || busy} onClick={save}>
            {busy ? 'Saving…' : 'Save'}
          </button>
          <button type="button" className="px-3 py-2 sn-btn sn-btn-muted text-sm" onClick={onClose}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}
