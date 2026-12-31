import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useEvent } from '../context/EventContext.jsx'
import {
  LOGIN_URL,
  addTeam,
  getAvatars,
  getDraft,
  getUsers,
  getUsersRsns,
  importSignups,
  moveDraftPlayer,
  removeSignup,
  saveSignup,
  setDraftCaptain,
  setDraftPublic,
} from '../api.js'
import { Loading, ErrorBox } from '../components/Status.jsx'
import Character from '../components/Character.jsx'
import { checkRsn, compact, findMember, pickFacts, playerFacts, readSheet, rsnMessage, rsnsOf } from '../lib/draft.js'

const REFRESH = 5000
const byName = (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
const hoursOf = (s) => parseInt(String(s.hours ?? '').match(/\d+/)?.[0] ?? '0', 10)
const inputCls = 'p-2 sn-field text-white text-sm'

export default function Draft() {
  const { selectedEventId, selectedEvent } = useEvent()
  const [draft, setDraft] = useState(null)
  const [error, setError] = useState('')
  const [users, setUsers] = useState([])
  const [tab, setTab] = useState(null)
  const [openId, setOpenId] = useState(null) // userId or 's' + signup id
  const [msg, setMsg] = useState(null) // { type, text }
  // An answer that left before a change may not put the old state back
  const round = useRef(0)
  const saving = useRef(0)
  const event = useRef(selectedEventId)
  event.current = selectedEventId

  const load = useCallback(async () => {
    const id = event.current
    if (!id) return
    const mine = ++round.current
    try {
      const d = await getDraft(id)
      if (mine !== round.current || id !== event.current) return
      setDraft(d)
      setError('')
    } catch (e) {
      if (mine === round.current && id === event.current) setError(e.message || String(e))
    }
  }, [])

  useEffect(() => {
    setDraft(null)
    setError('')
    setMsg(null)
    setOpenId(null)
    setTab(null)
    load()
    const timer = setInterval(() => {
      if (!document.hidden && !saving.current) load()
    }, REFRESH)
    return () => clearInterval(timer)
  }, [selectedEventId, load])

  const editor = !!draft?.editor
  const loadUsers = useCallback(() => getUsersRsns().then(setUsers).catch(() => {}), [])
  useEffect(() => {
    if (editor) loadUsers()
  }, [editor, loadUsers])

  // Saves a change; `now` shows it right away, the server's answer follows.
  const change = useCallback(
    async (action, now) => {
      round.current++
      saving.current++
      if (now) setDraft(now)
      setMsg(null)
      let done = false
      try {
        const r = await action(event.current)
        done = r?.message || true
      } catch (e) {
        setMsg({ type: 'error', text: e.message || String(e) })
      }
      saving.current--
      await load()
      return done
    },
    [load],
  )

  const view = useMemo(() => {
    if (!draft) return null
    const signupOf = new Map(draft.signups.filter((s) => s.userId).map((s) => [s.userId, s]))
    const onTeam = new Set()
    const teams = draft.teams.map((t) => {
      const members = t.members.map((m) => {
        onTeam.add(m.userId)
        return { ...signupOf.get(m.userId), ...m, signup: signupOf.get(m.userId), teamId: t.id }
      })
      const role = (id) => members.find((m) => id && m.userId === id)
      const captains = [role(t.captain), role(t.cocaptain)].filter((m, i, l) => m && l.indexOf(m) === i)
      const picks = members
        .filter((m) => !captains.includes(m))
        .sort((a, b) => (a.pickNo ?? 1e9) - (b.pickNo ?? 1e9) || byName(a, b))
      return { ...t, captains, picks }
    })
    const pool = draft.signups.filter((s) => !s.userId || !onTeam.has(s.userId)).map((s) => ({ ...s, signup: s, teamId: null }))
    const last = teams.flatMap((t) => t.picks.concat(t.captains)).filter((m) => m.pickNo).sort((a, b) => b.pickNo - a.pickNo)[0]
    return { teams, pool, last, all: pool.concat(teams.flatMap((t) => t.captains.concat(t.picks))) }
  }, [draft])

  const checks = useMemo(() => {
    if (!editor || !users.length) return new Map()
    const m = new Map()
    for (const s of draft.signups) {
      const user = users.find((u) => u.userId === s.userId) || null
      m.set(s.id, { user, rsn: checkRsn(s.rsn, user, users), suggestions: user ? [] : findMember({ name: s.signedName, rsn: s.rsn || '' }, users).suggestions })
    }
    return m
  }, [editor, draft, users])
  const toCheck = [...checks.values()].filter((c) => !c.user || !c.rsn.ok).length

  if (error && !draft) return <ErrorBox message={error} />
  if (!draft) return <Loading />

  if (!editor && !draft.public) {
    return (
      <div className="max-w-md mx-auto mt-20 sn-card p-8">
        <h1 className="sn-section-title mb-4">Draft</h1>
        <p className="text-slate-300">The draft of {selectedEvent?.name ?? 'this bingo'} is not open to everybody yet.</p>
        <p className="mt-4 text-sm text-slate-400">
          Council or bingo admin? <a href={LOGIN_URL} className="text-sn-cyan hover:underline">Log in with Discord</a>, then open this page again.
        </p>
      </div>
    )
  }

  function move(player, teamId) {
    if ((player.teamId ?? null) === (teamId ?? null)) return
    if (!player.userId) {
      setOpenId('s' + player.id)
      setMsg({ type: 'error', text: `Choose which member ${player.name} is first.` })
      return
    }
    const top = Math.max(0, ...draft.signups.map((s) => s.pickNo || 0))
    change(
      (id) => moveDraftPlayer({ event_id: id, userId: player.userId, team_id: teamId, from_team: player.teamId }),
      (d) => ({
        ...d,
        signups: d.signups.map((s) => (s.userId === player.userId ? { ...s, pickNo: teamId ? top + 1 : null } : s)),
        teams: d.teams.map((t) => ({
          ...t,
          members: t.members
            .filter((m) => m.userId !== player.userId)
            .concat(t.id === teamId ? [{ team_id: t.id, userId: player.userId, name: player.name, rsn: player.rsn }] : []),
        })),
      }),
    )
  }

  const shown = editor ? tab ?? (draft.signups.length ? 'draft' : 'signups') : 'draft'
  const open = openId && view.all.find((p) => (p.userId ? p.userId === openId : 's' + p.id === openId) || 's' + p.signup?.id === openId)
  const openPlayer = (p) => setOpenId(p.userId || 's' + p.id)

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="sn-page-title">Draft</h1>
        {editor && (
          <div className="flex items-center gap-4 flex-wrap">
            <label className="flex items-center gap-2 text-sm text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={!!draft.public}
                onChange={(e) => {
                  const shownToAll = e.target.checked
                  change((id) => setDraftPublic({ event_id: id, public: shownToAll }), (d) => ({ ...d, public: shownToAll }))
                }}
              />
              Everybody can see the draft
            </label>
            <div className="flex gap-2">
              {[['draft', 'Draft'], ['signups', toCheck ? `Signups (${toCheck} to check)` : 'Signups']].map(([key, label]) => (
                <button key={key} type="button" onClick={() => setTab(key)} className={shown === key ? 'sn-tab is-active' : 'sn-tab'}>
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div role="status" aria-live="polite">
        {error && <Note type="error">No connection, trying again: {error}</Note>}
        {msg && <Note type={msg.type}>{msg.text}</Note>}
      </div>

      {shown === 'draft' ? (
        <Board view={view} editor={editor} checks={checks} move={move} openPlayer={openPlayer} change={change} eventId={selectedEventId} />
      ) : (
        <Signups draft={draft} view={view} users={users} checks={checks} change={change} setMsg={setMsg} stay={() => setTab('signups')} loadUsers={loadUsers} openPlayer={openPlayer} />
      )}

      {editor && open && (
        <PlayerWindow key={openId} player={open} view={view} users={users} check={checks.get(open.signup?.id)} change={change} move={move} onClose={() => setOpenId(null)} setOpenId={setOpenId} msg={msg} />
      )}
    </div>
  )
}

function Note({ type, children }) {
  const look = type === 'error' ? 'border-rose-400/30 bg-rose-500/10 text-rose-200' : 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200'
  return <div className={`p-3 rounded-md border text-sm mb-2 whitespace-pre-line ${look}`}>{children}</div>
}

// ---------- THE DRAFT ----------

// Dragging with the mouse or a pen: works on every browser, and the page scrolls
// along near the edges. On a phone you tap a name and choose the team, because
// there a finger on the list has to scroll. A place to drop has data-zone.
function useDrag(onDrop) {
  const [drag, setDrag] = useState(null) // { player, over }
  const ghost = useRef(null)
  const drop = useRef(onDrop)
  drop.current = onDrop
  const stop = useRef(null)
  const justDropped = useRef(false)
  useEffect(() => () => stop.current?.(), [])

  function start(e, player) {
    justDropped.current = false
    if (e.button !== 0 || e.pointerType === 'touch') return
    stop.current?.()
    const from = { x: e.clientX, y: e.clientY }
    let at = from
    let moving = false
    let over = null
    let frame = 0
    const look = () => {
      const zone = document.elementFromPoint(at.x, at.y)?.closest('[data-zone]')?.dataset.zone ?? null
      if (zone !== over) {
        over = zone
        setDrag({ player, over })
      }
      if (ghost.current) ghost.current.style.transform = `translate(${at.x + 12}px, ${at.y + 8}px)`
    }
    const tick = () => {
      const edge = 70
      const by = at.y < edge ? at.y - edge : at.y > window.innerHeight - edge ? at.y - window.innerHeight + edge : 0
      if (by) window.scrollBy(0, by / 4)
      look()
      frame = requestAnimationFrame(tick)
    }
    const move = (ev) => {
      at = { x: ev.clientX, y: ev.clientY }
      if (!moving && Math.hypot(at.x - from.x, at.y - from.y) > 5) {
        moving = true
        setDrag({ player, over })
        frame = requestAnimationFrame(tick)
      }
    }
    const end = (ev) => {
      if (moving && ev.type === 'pointerup') {
        at = { x: ev.clientX, y: ev.clientY }
        look()
      }
      const target = moving && ev.type === 'pointerup' ? over : null
      justDropped.current = moving
      stop.current()
      if (target) drop.current(player, target)
    }
    const key = (ev) => ev.key === 'Escape' && end(ev)
    stop.current = () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
      window.removeEventListener('keydown', key)
      window.removeEventListener('blur', end)
      stop.current = null
      setDrag(null)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
    window.addEventListener('keydown', key)
    window.addEventListener('blur', end)
  }
  // The click that ends a drag may not open the player
  const clicked = () => {
    const real = !justDropped.current
    justDropped.current = false
    return real
  }
  return { drag, ghost, start, clicked }
}

function Board({ view, editor, checks, move, openPlayer, change, eventId }) {
  const [sort, setSort] = useState('name')
  const { drag, ghost, start, clicked } = useDrag((player, zone) => move(player, zone === 'list' ? null : Number(zone)))
  const { teams, pool, last } = view

  const list = useMemo(
    () => [...pool].sort((a, b) => (sort === 'hours' ? hoursOf(b) - hoursOf(a) : 0) || byName(a, b)),
    [pool, sort],
  )
  const perTeam = teams.length ? Math.ceil(view.all.length / teams.length) - 2 : 0
  const rows = Math.max(1, perTeam, ...teams.map((t) => t.picks.length))

  const zone = (id) => (editor ? { 'data-zone': id } : {})
  const isOver = (id) => (drag && drag.over === String(id) ? 'is-over' : '')
  const player = (p, extra = '') => {
    const c = checks.get(p.signup?.id)
    const Tag = editor ? 'button' : 'span'
    const problem = c && (!c.user ? 'Member not found yet' : !c.rsn.ok ? 'Account not in the account list' : '')
    return (
      <Tag key={p.userId || 's' + p.id} {...(editor ? { type: 'button', onPointerDown: (e) => start(e, p), onClick: () => clicked() && openPlayer(p) } : {})} className={`sn-pick ${extra} ${drag && drag.player.userId === p.userId && drag.player.id === p.id ? 'opacity-40' : ''}`}>
        <span className="truncate">{p.name}</span>
        {editor && !p.teamId && p.hours && <small>{p.hours}</small>}
        {problem && <b title={problem} aria-label={problem}>!</b>}
      </Tag>
    )
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_500px] items-start">
        <section className={`sn-card sn-drop p-4 ${isOver('list')}`} {...zone('list')}>
          <div className="flex items-center justify-between gap-3 flex-wrap mb-3">
            <h2 className="sn-section-title">Picks left: {pool.length}</h2>
            {editor && (
              <label className="text-sm text-slate-400 flex items-center gap-2">
                Sort by
                <select value={sort} onChange={(e) => setSort(e.target.value)} className="sn-select">
                  <option value="name">Name</option>
                  <option value="hours">Hours</option>
                </select>
              </label>
            )}
          </div>
          {list.length ? (
            <div className="grid gap-1 grid-cols-[repeat(auto-fill,minmax(150px,1fr))]">{list.map((p) => player(p))}</div>
          ) : (
            <p className="text-slate-400 text-sm">{view.all.length ? 'Everybody is picked.' : 'There are no signups yet.'}</p>
          )}
          {editor && list.length > 0 && (
            <p className="mt-3 text-xs text-slate-400">Drag a player to a team, or click a name for the signup and a list of teams.</p>
          )}
        </section>
        <RecentPick player={last} team={last && teams.find((t) => t.id === last.teamId)} />
      </div>

      {teams.length > 0 ? (
        <div className="overflow-x-auto">
          <div className="grid gap-1 min-w-full" style={{ gridTemplateColumns: `88px repeat(${teams.length}, minmax(150px, 1fr))` }}>
            <div className="sn-draft-col">
              <div className="sn-draft-head">Team</div>
              <div className="sn-draft-caps text-slate-400 justify-center">Captains</div>
              {Array.from({ length: rows }, (_, i) => (
                <div key={i} className="sn-draft-row justify-center text-slate-400">{i + 1}</div>
              ))}
            </div>
            {teams.map((t) => (
              <section key={t.id} aria-label={t.name} className={`sn-draft-col sn-drop ${isOver(t.id)}`} {...zone(t.id)}>
                <h2 className="sn-draft-head">{t.name}</h2>
                <div className="sn-draft-caps">{t.captains.map((p) => player(p, 'is-captain'))}</div>
                {Array.from({ length: rows }, (_, i) => (
                  <div key={i} className="sn-draft-row">{t.picks[i] && player(t.picks[i])}</div>
                ))}
              </section>
            ))}
          </div>
        </div>
      ) : (
        !editor && <p className="text-slate-400">The teams are not made yet.</p>
      )}

      {drag && (
        <div ref={ghost} className="sn-pick sn-ghost" aria-hidden="true" style={{ transform: 'translate(-999px, 0)' }}>
          {drag.player.name}
        </div>
      )}
      {editor && <NewTeam pool={pool} change={change} eventId={eventId} />}
    </div>
  )
}

function NewTeam({ pool, change, eventId }) {
  const [name, setName] = useState('')
  const [cap, setCap] = useState('')
  const [co, setCo] = useState('')
  const known = pool.filter((p) => p.userId).sort(byName)
  const wants = known.filter((p) => /^(yes|maybe)/i.test(p.captain || ''))
  const others = known.filter((p) => !wants.includes(p))
  const find = (id) => known.find((p) => p.userId === id)
  const options = (skip) => (
    <>
      {wants.length > 0 && (
        <optgroup label="Wants to be captain">
          {wants.filter((p) => p.userId !== skip).map((p) => <option key={p.userId} value={p.userId}>{p.name} ({p.captain})</option>)}
        </optgroup>
      )}
      <optgroup label="Other players">
        {others.filter((p) => p.userId !== skip).map((p) => <option key={p.userId} value={p.userId}>{p.name}</option>)}
      </optgroup>
    </>
  )
  const ready = name.trim() && find(cap)
  return (
    <form
      className="sn-card p-4 flex gap-3 flex-wrap items-end"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!ready) return
        const ok = await change(() =>
          addTeam({
            event_id: eventId,
            name: name.trim(),
            captain_userid: cap,
            captain_rsn: find(cap).rsn,
            cocaptain_userid: find(co)?.userId || null,
            cocaptain_rsn: find(co)?.rsn || null,
          }),
        )
        if (ok) {
          setName('')
          setCap('')
          setCo('')
        }
      }}
    >
      <label className="text-sm text-slate-300">
        New team
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} placeholder="Team name" className={`block mt-1 ${inputCls}`} />
      </label>
      <label className="text-sm text-slate-300">
        Captain
        <select value={cap} onChange={(e) => setCap(e.target.value)} className={`block mt-1 ${inputCls}`}>
          <option value="">Choose…</option>
          {options(co)}
        </select>
      </label>
      <label className="text-sm text-slate-300">
        Co-captain
        <select value={co} onChange={(e) => setCo(e.target.value)} className={`block mt-1 ${inputCls}`}>
          <option value="">None</option>
          {options(cap)}
        </select>
      </label>
      <button type="submit" disabled={!ready} className="px-3 py-2 sn-btn sn-btn-emerald text-sm">Add team</button>
      <p className="text-xs text-slate-400 basis-full">
        Rename or delete a team, or give it a logo, in the <Link to="/builder" className="text-sn-cyan hover:underline">Builder</Link> under Teams.
      </p>
    </form>
  )
}

function RecentPick({ player, team }) {
  const [people, setPeople] = useState(null)
  const [info, setInfo] = useState({ key: null, facts: [], profile: null })
  const [turn, setTurn] = useState(0)
  const key = player?.userId ?? null

  useEffect(() => {
    Promise.all([getUsers().catch(() => []), getAvatars().catch(() => [])]).then(([users, avatars]) => setPeople({ users, avatars }))
  }, [])
  const user = people?.users.find((u) => u.displayName === player?.name)
  const avatar = people?.avatars.find((a) => a.displayName === player?.name)?.discordProfileImageUrl

  useEffect(() => {
    setTurn(0)
    if (!key || !people) return
    let active = true
    playerFacts(player.rsn, user).then((r) => active && setInfo({ key, ...r }))
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, player?.rsn, people])

  const ready = info.key === key
  const facts = ready ? pickFacts(info.facts, (player?.pickNo ?? 0) * 31 + (player?.id ?? 0) + turn * 7919) : []
  return (
    <section className="sn-card p-4 lg:min-h-[360px]">
      <h2 className="sn-section-title mb-3">Recent pick</h2>
      {!player ? (
        <p className="text-slate-400 text-sm">Nobody is picked yet.</p>
      ) : (
        <div className="flex gap-4 flex-col sm:flex-row lg:flex-col xl:flex-row">
          <div className="flex-1 min-w-0" aria-live="polite">
          <div className="flex items-center gap-4">
            <Avatar key={avatar} url={avatar} name={player.name} />
            <div className="min-w-0">
              <p className="text-2xl font-bold text-white break-words leading-tight">{player.name}</p>
              <p className="text-sm text-sn-cyan font-semibold break-words">{team?.name}</p>
              {player.rsn && <p className="text-sm text-slate-400">Plays on {player.rsn}</p>}
            </div>
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-2 min-h-[132px] content-start">
            {!ready && <p className="text-sm text-slate-400 col-span-2">Looking up {player.name}…</p>}
            {ready && !facts.length && <p className="text-sm text-slate-400 col-span-2">Nothing found about this player.</p>}
            {facts.map(([label, value]) => (
              <div key={label} className="sn-subcard p-2">
                <dt className="text-xs text-slate-400">{label}</dt>
                <dd className="font-semibold text-white text-sm">{value}</dd>
              </div>
            ))}
          </dl>
          {ready && (
            <p className="mt-3 flex gap-4 text-sm">
              {info.facts.length > 4 && (
                <button type="button" onClick={() => setTurn((t) => t + 1)} className="text-sn-cyan hover:underline">Other stats</button>
              )}
              {info.profile && (
                <a href={info.profile} target="_blank" rel="noopener noreferrer" className="text-sn-cyan hover:underline">RuneProfile</a>
              )}
            </p>
          )}
          </div>
          {ready && info.character && <Character rsn={info.character} className="h-[290px] w-full sm:w-[170px] lg:w-full xl:w-[170px] shrink-0" />}
        </div>
      )}
    </section>
  )
}

function Avatar({ url, name }) {
  const [failed, setFailed] = useState(false)
  return url && !failed ? (
    <img src={url.replace(/\?size=\d+$/, '?size=256')} alt="" width="96" height="96" onError={() => setFailed(true)} className="w-24 h-24 rounded-full object-cover shrink-0" style={{ borderRadius: '50%' }} />
  ) : (
    <span aria-hidden="true" className="w-24 h-24 shrink-0 grid place-items-center text-4xl font-bold text-sn-cyan bg-sn-head" style={{ borderRadius: '50%' }}>
      {name.trim()[0]?.toUpperCase()}
    </span>
  )
}

// ---------- ONE PLAYER ----------

function PlayerWindow({ player, view, users, check, change, move, onClose, setOpenId, msg }) {
  const s = player.signup
  const [rsn, setRsn] = useState(player.rsn ?? '')
  const box = useRef(null)
  const team = view.teams.find((t) => t.id === player.teamId)
  const role = team?.captain === player.userId && player.userId ? 'captain' : team?.cocaptain === player.userId && player.userId ? 'cocaptain' : null

  useEffect(() => {
    const before = document.activeElement
    box.current?.focus()
    return () => before?.focus?.()
  }, [])

  const saveRsn = (value) => {
    setRsn(value)
    change((id) => saveSignup({ event_id: id, id: s.id, rsn: value }))
  }
  return (
    <div className="fixed inset-0 bg-black/70 flex justify-center items-center z-50 p-4" onClick={onClose} onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={player.name} className="sn-card sn-modal p-6 w-full max-w-2xl max-h-[88vh] overflow-y-auto space-y-5 outline-none" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="sn-section-title">{player.name}</h2>
            <p className="text-sm text-slate-400 mt-1">
              {team ? `${role === 'captain' ? 'Captain of' : role === 'cocaptain' ? 'Co-captain of' : 'Plays for'} ${team.name}` : 'Not picked yet'}
              {s?.hours && `, ${s.hours} hours`}
              {s?.captain && `, captain: ${s.captain.toLowerCase()}`}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="text-slate-400 hover:text-white text-2xl leading-none px-2">×</button>
        </div>
        {msg && <Note type={msg.type}>{msg.text}</Note>}

        {!player.userId && (
          <div>
            <h3 className="font-semibold text-white mb-2">Which member is this?</h3>
            <MemberChoice signup={s} check={check} users={users} change={change} onDone={(id) => setOpenId(id)} />
          </div>
        )}

        {player.userId && (
          <div>
            <h3 className="font-semibold text-white mb-2">Team</h3>
            <div className="flex gap-2 flex-wrap">
              {view.teams.map((t) => (
                <button key={t.id} type="button" disabled={t.id === player.teamId} aria-pressed={t.id === player.teamId} onClick={() => move(player, t.id)} className={t.id === player.teamId ? 'sn-tab is-active' : 'sn-tab'}>
                  {t.name}
                </button>
              ))}
              {team && <button type="button" onClick={() => move(player, null)} className="sn-tab">Back to the list</button>}
              {!view.teams.length && <p className="text-sm text-slate-400">Make the teams first.</p>}
            </div>
            {team && (
              <div className="flex gap-4 mt-3 text-sm">
                {role !== 'captain' && <button type="button" className="text-sn-cyan hover:underline" onClick={() => change((id) => setDraftCaptain({ event_id: id, userId: player.userId, role: 'captain' }))}>Make captain</button>}
                {role !== 'cocaptain' && <button type="button" className="text-sn-cyan hover:underline" onClick={() => change((id) => setDraftCaptain({ event_id: id, userId: player.userId, role: 'cocaptain' }))}>Make co-captain</button>}
              </div>
            )}
          </div>
        )}

        {s && (
          <form onSubmit={(e) => { e.preventDefault(); saveRsn(rsn.trim()) }}>
            <label className="font-semibold text-white">
              Account for this bingo
              <span className="flex gap-2 mt-2 font-normal">
                <input value={rsn} onChange={(e) => setRsn(e.target.value)} maxLength={12} className={inputCls} />
                <button type="submit" disabled={rsn.trim() === (player.rsn ?? '')} className="px-3 py-2 sn-btn text-sm">Save</button>
              </span>
            </label>
            <AccountState check={check} rsn={s.rsn} onUse={saveRsn} />
          </form>
        )}

        {s?.details?.length > 0 && (
          <dl className="grid gap-x-5 gap-y-2 sm:grid-cols-[130px_1fr] text-sm">
            {s.details.map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="text-slate-400">{label}</dt>
                <dd className="text-slate-200 whitespace-pre-line break-words">{value}</dd>
              </div>
            ))}
          </dl>
        )}

        {s && (
          <div className="flex justify-between gap-3 flex-wrap text-sm text-slate-400 border-t border-sn-line pt-4">
            <span>{s.signedAt ? `Signed up as ${s.signedName} on ${s.signedAt}` : 'Added by hand'}</span>
            <button
              type="button"
              className="text-rose-400 hover:underline"
              onClick={async () => {
                if (!confirm(`Remove ${player.name} from this bingo${team ? ` and from ${team.name}` : ''}?`)) return
                if (await change((id) => removeSignup({ event_id: id, id: s.id }))) onClose()
              }}
            >
              Does not play anymore
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

function AccountState({ check, rsn, onUse }) {
  if (!check) return null
  const { user, rsn: c } = check
  if (c.ok) return <p className="mt-2 text-sm text-emerald-300">In the account list.</p>
  if (!user) return null
  return (
    <div className="mt-2 text-sm text-amber-200 space-y-1">
      <p>
        {c.empty ? 'No account filled in.' : `${rsn} is not in the account list yet.`} Listed: {rsnsOf(user).join(', ') || 'nothing'}.
        {c.owner && ` ${rsn} is in the list of ${c.owner.displayName}.`}
      </p>
      {rsnsOf(user).map((r) => (
        <button key={r} type="button" onClick={() => onUse(r)} className="mr-4 text-sn-cyan hover:underline">Use {r}</button>
      ))}
    </div>
  )
}

function MemberChoice({ signup, check, users, change, onDone }) {
  const [other, setOther] = useState('')
  const choose = async (userId) => {
    if (await change((id) => saveSignup({ event_id: id, id: signup.id, userId }))) onDone?.(userId)
  }
  return (
    <div className="flex gap-2 flex-wrap items-center text-sm">
      {check?.suggestions.map(({ user, why }) => (
        <button key={user.userId} type="button" onClick={() => choose(user.userId)} className="sn-tab" title={why}>
          {user.displayName} <small className="text-slate-400 normal-case">({why})</small>
        </button>
      ))}
      <select value={other} onChange={(e) => setOther(e.target.value)} aria-label="Another member" className={inputCls}>
        <option value="">Another member…</option>
        {users.map((u) => (
          <option key={u.userId} value={u.userId}>{u.displayName}{u.mainRSN ? ` (${u.mainRSN})` : ''}</option>
        ))}
      </select>
      <button type="button" disabled={!other} onClick={() => choose(other)} className="px-3 py-2 sn-btn">Choose</button>
    </div>
  )
}

// ---------- SIGNUPS ----------

function Signups({ draft, view, users, checks, change, setMsg, stay, loadUsers, openPlayer }) {
  const [text, setText] = useState('')
  const [copied, setCopied] = useState(false)
  const [refreshing, setRefreshing] = useState(false)

  const sheet = useMemo(() => {
    const { signups, error } = readSheet(text)
    // Signed up twice: the last one counts
    const last = new Map()
    const twice = []
    for (const s of signups) {
      const found = findMember(s, users)
      const key = found.user?.userId ?? compact(s.name)
      if (last.has(key)) {
        twice.push(s.name)
        last.delete(key)
      }
      last.set(key, { ...s, userId: found.user?.userId ?? null, missing: !found.user, badRsn: found.user && !checkRsn(s.rsn, found.user, users).ok })
    }
    const list = [...last.values()]
    const inSheet = new Set(list.flatMap((s) => [s.userId, s.name.toLowerCase()]))
    const gone = list.length ? draft.signups.filter((s) => s.signedAt && !inSheet.has(s.userId) && !inSheet.has(s.signedName.toLowerCase())).map((s) => s.name) : []
    return { list, error, twice, gone }
  }, [text, users, draft.signups])

  const missing = draft.signups.map((s) => ({ user: checks.get(s.id)?.user, rsn: s.rsn, c: checks.get(s.id) })).filter((m) => m.user && m.rsn && !m.c.rsn.ok)
  const message = rsnMessage(missing)
  const playerOf = (s) => view.all.find((p) => p.signup?.id === s.id)
  const problem = (s) => {
    const c = checks.get(s.id)
    return c && (!c.user ? 2 : c.rsn.ok ? 0 : 1)
  }
  const list = [...draft.signups].sort((a, b) => (problem(b) || 0) - (problem(a) || 0) || byName(a, b))

  return (
    <div className="space-y-5">
      <section className="sn-card p-4 space-y-3">
        <h2 className="sn-section-title">Paste the signup sheet</h2>
        <p className="text-sm text-slate-400">
          Select everything in the sheet including the top row, copy it and paste it here. You can do this again when there are new signups: teams, chosen members and changed accounts stay.
        </p>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} aria-label="Signup sheet" className="w-full p-3 font-mono text-xs sn-field text-white" />
        {sheet.error && <p className="text-sm text-rose-300">{sheet.error}</p>}
        {sheet.list.length > 0 && (
          <div className="text-sm text-slate-300 space-y-1">
            <p>
              {sheet.list.length} signups: {sheet.list.filter((s) => !s.missing).length} members found, {sheet.list.filter((s) => s.missing).length} to choose, {sheet.list.filter((s) => s.badRsn).length} accounts not in the account list.
            </p>
            {sheet.twice.length > 0 && <p>Signed up twice, the last one counts: {sheet.twice.join(', ')}.</p>}
            {sheet.gone.length > 0 && <p>In the draft but not in this sheet: {sheet.gone.join(', ')}. They stay until you remove them.</p>}
          </div>
        )}
        <button
          type="button"
          disabled={!sheet.list.length || !users.length}
          onClick={async () => {
            stay()
            const done = await change((id) => importSignups({ event_id: id, signups: sheet.list.map(({ missing: _m, badRsn: _b, ...s }) => s) }))
            if (done) {
              setText('')
              setMsg({ type: 'success', text: done })
            }
          }}
          className="px-3 py-2 sn-btn sn-btn-emerald text-sm"
        >
          Add signups
        </button>
      </section>

      {message && (
        <section className="sn-card p-4 space-y-3">
          <h2 className="sn-section-title">Accounts to add</h2>
          <p className="text-sm text-slate-400">
            Paste this in Discord. The numbers turn into mentions, so these {missing.length} get a ping: {missing.map((m) => m.user.displayName).join(', ')}.
          </p>
          <textarea readOnly value={message} rows={Math.min(12, missing.length + 1)} aria-label="Message for Discord" onFocus={(e) => e.target.select()} className="w-full p-3 font-mono text-xs sn-field text-white" />
          <div className="flex gap-3 flex-wrap">
            <button
              type="button"
              className="px-3 py-2 sn-btn text-sm"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(message)
                  setCopied(true)
                  setTimeout(() => setCopied(false), 2000)
                } catch {
                  setMsg({ type: 'error', text: 'Copying did not work. Click in the text and press Ctrl+C.' })
                }
              }}
            >
              {copied ? 'Copied' : 'Copy message'}
            </button>
            <button type="button" disabled={refreshing} className="px-3 py-2 sn-ghost-btn text-sm" onClick={async () => { setRefreshing(true); await loadUsers(); setRefreshing(false) }}>
              {refreshing ? 'Checking…' : 'Check the accounts again'}
            </button>
          </div>
        </section>
      )}

      {list.length > 0 && (
        <section className="overflow-x-auto">
          <table className="sn-table w-full text-sm">
            <thead>
              <tr className="text-left">
                {['Player', 'Account', 'Hours', 'Captain', 'Team', 'Signed up'].map((h) => <th key={h} className="px-4 py-3">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {list.map((s) => {
                const c = checks.get(s.id)
                const p = playerOf(s)
                return (
                  <tr key={s.id}>
                    <td className="px-4 py-2">
                      <button type="button" onClick={() => p && openPlayer(p)} className="font-semibold text-white hover:text-sn-cyan text-left">{s.name}</button>
                      {c && !c.user && (
                        <div className="mt-1 space-y-1">
                          <p className="text-amber-200">Not found. Which member is this?</p>
                          <MemberChoice signup={s} check={c} users={users} change={change} />
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-2">
                      {s.rsn || '-'}
                      {c?.user && !c.rsn.ok && <span className="block text-amber-200">{c.rsn.almost ? `Listed as ${c.rsn.almost}` : c.rsn.owner ? `In the list of ${c.rsn.owner.displayName}` : 'Not in the account list'}</span>}
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap">{s.hours}</td>
                    <td className="px-4 py-2">{s.captain}</td>
                    <td className="px-4 py-2">{view.teams.find((t) => t.id === p?.teamId)?.name}</td>
                    <td className="px-4 py-2 whitespace-nowrap text-slate-400">{s.signedAt?.split(' ')[0]}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </section>
      )}
      <AddPlayer users={users} taken={new Set(view.all.map((p) => p.userId))} change={change} />
    </div>
  )
}

function AddPlayer({ users, taken, change }) {
  const [userId, setUserId] = useState('')
  const [rsn, setRsn] = useState('')
  const [hours, setHours] = useState('')
  const user = users.find((u) => u.userId === userId)
  return (
    <form
      className="sn-card p-4 flex gap-3 flex-wrap items-end"
      onSubmit={async (e) => {
        e.preventDefault()
        if (userId && (await change((id) => saveSignup({ event_id: id, userId, rsn, hours })))) {
          setUserId('')
          setRsn('')
          setHours('')
        }
      }}
    >
      <label className="text-sm text-slate-300">
        Add a player without the form
        <select value={userId} onChange={(e) => { setUserId(e.target.value); setRsn(rsnsOf(users.find((u) => u.userId === e.target.value))[0] ?? '') }} className={`block mt-1 ${inputCls}`}>
          <option value="">Choose a member…</option>
          {users.filter((u) => !taken.has(u.userId)).map((u) => <option key={u.userId} value={u.userId}>{u.displayName}</option>)}
        </select>
      </label>
      <label className="text-sm text-slate-300">
        Account
        <input list="draft-accounts" value={rsn} onChange={(e) => setRsn(e.target.value)} maxLength={12} className={`block mt-1 ${inputCls}`} />
        <datalist id="draft-accounts">{rsnsOf(user).map((r) => <option key={r} value={r} />)}</datalist>
      </label>
      <label className="text-sm text-slate-300">
        Hours
        <input value={hours} onChange={(e) => setHours(e.target.value)} maxLength={20} placeholder="20-30" className={`block mt-1 w-24 ${inputCls}`} />
      </label>
      <button type="submit" disabled={!userId} className="px-3 py-2 sn-btn text-sm">Add player</button>
    </form>
  )
}
