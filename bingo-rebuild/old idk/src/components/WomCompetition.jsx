import { useEffect, useState } from 'react'
import { getWomCompetition, saveWomCompetition } from '../api.js'

const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`

/** Makes the WiseOldMan competition of a bingo from its teams, or sends the teams again after a trade. */
export default function WomCompetition({ eventId, onSaved }) {
  const [data, setData] = useState(null)
  const [title, setTitle] = useState('')
  const [extra, setExtra] = useState({}) // the accounts that take part next to the one under Teams
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')

  async function load() {
    try {
      const d = await getWomCompetition(eventId)
      setData(d)
      setTitle(d.title)
      setExtra(Object.fromEntries(d.teams.flatMap((t) => [
        ...t.players.flatMap((p) => p.alts.filter((a) => a.on).map((a) => [a.rsn, true])),
        ...t.unknown.map((n) => [n, true]),
      ])))
    } catch (e) {
      setErr(e.message || String(e))
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventId])

  if (!data) return err ? <p className="text-rose-400 text-sm">{err}</p> : null

  const accounts = (t) => [
    ...t.players.flatMap((p) => [p.rsn, ...p.alts.map((a) => a.rsn).filter((n) => extra[n])]),
    ...t.unknown.filter((n) => extra[n]),
  ].filter(Boolean)
  const total = data.teams.reduce((n, t) => n + accounts(t).length, 0)
  const nobody = data.teams.flatMap((t) => t.players.filter((p) => !p.rsn).map((p) => p.name))
  const what = `${count(data.teams.length, 'team')} and ${count(total, 'account')}`
  const link = data.womId && `https://wiseoldman.net/competitions/${data.womId}`

  // Why it can't be made or changed now
  const stop = !data.ready
    ? 'The server does not know the code of the Sanity group on WiseOldMan yet. Put it in flask.env as WOM_GROUP_CODE and restart the server.'
    : data.womId && !data.found
      ? 'WiseOldMan does not answer, or this competition does not exist.'
      : data.womId && !data.linked
        ? 'This competition is not linked to the Sanity group, so it can only be changed on wiseoldman.net.'
        : data.started
          ? 'The bingo has started. From now on, change the competition on wiseoldman.net itself.'
          : data.teams.length < 2
            ? 'Make the teams first, under Teams or in the draft.'
            : ''

  async function save() {
    const question = data.womId
      ? `Send ${what} to WiseOldMan? They replace the teams that are there now.`
      : `Make this competition on WiseOldMan, with ${what}? Everybody can see it there.`
    if (!window.confirm(question)) return
    setErr('')
    setMsg('')
    setBusy(true)
    try {
      const r = await saveWomCompetition({
        event_id: eventId,
        wom_id: data.womId,
        title,
        teams: data.teams.map((t) => ({ id: t.id, accounts: accounts(t) })),
      })
      setMsg(r.message)
      await Promise.all([load(), onSaved()])
    } catch (e) {
      setErr(e.message || String(e))
    } finally {
      setBusy(false)
    }
  }

  const chip = (rsn, label, unknown = false) => (
    <button
      key={rsn}
      type="button"
      aria-pressed={!!extra[rsn]}
      onClick={() => setExtra({ ...extra, [rsn]: !extra[rsn] })}
      disabled={!!stop || busy}
      className={`px-2 py-0.5 rounded border text-xs ${
        extra[rsn]
          ? unknown ? 'border-amber-400/60 bg-amber-500/10 text-amber-200' : 'border-sn-cyan bg-sn-cyan/10 text-sn-cyan'
          : 'border-sn-line text-slate-400 hover:text-white'
      }`}
    >
      {extra[rsn] ? '✓ ' : '+ '}
      {label}
    </button>
  )

  return (
    <div className="sn-card p-4 space-y-4">
      <div>
        <h3 className="sn-card-title">Competition on WiseOldMan</h3>
        <p className="text-sm text-slate-400">
          {link ? (
            <>
              This bingo is linked to{' '}
              <a href={link} target="_blank" rel="noreferrer" className="text-sn-cyan hover:underline">
                competition {data.womId}
              </a>
              . Did a team change? Send the teams again.
            </>
          ) : (
            'Make it after the draft and before the bingo starts. It gives the EHB of every player and team.'
          )}
        </p>
      </div>
      {err && <p role="alert" className="text-sm text-rose-300">{err}</p>}
      {msg && <p role="status" className="text-sm text-emerald-300">{msg}</p>}
      {stop && <p className="text-sm text-amber-200">{stop}</p>}

      {data.teams.length > 0 && (
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {data.teams.map((t) => (
            <div key={t.id} className="sn-subcard p-3 text-sm">
              <p className="font-bold text-white mb-2">
                {t.name} <span className="font-normal text-slate-400">{count(accounts(t).length, 'account')}</span>
              </p>
              <ul className="space-y-1">
                {t.players.map((p) => (
                  <li key={p.name} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className={p.rsn ? 'text-slate-200' : 'text-rose-300'}>{p.rsn ?? `${p.name} has no account`}</span>
                    {p.alts.map((a) => chip(a.rsn, a.rsn))}
                  </li>
                ))}
              </ul>
              {t.unknown.length > 0 && (
                <div className="mt-3">
                  <p className="text-xs text-amber-200 mb-1">On WiseOldMan, but on no team here:</p>
                  <div className="flex flex-wrap gap-1">{t.unknown.map((n) => chip(n, n, true))}</div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {!stop && (
        <>
          <p className="text-xs text-slate-400">
            The first name is the account picked under Teams. Click an alt if it takes part too.
          </p>
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-sm text-slate-300">
              Title
              <input
                value={title}
                maxLength={50}
                onChange={(e) => setTitle(e.target.value)}
                className="block mt-1 w-72 max-w-full p-2 sn-field text-white text-sm"
              />
            </label>
            <button
              onClick={save}
              disabled={busy || !title.trim() || nobody.length > 0}
              className="px-4 py-2 sn-btn text-sm font-bold disabled:opacity-50"
            >
              {busy ? 'Asking WiseOldMan...' : data.womId ? 'Send the teams again' : 'Make the competition'}
            </button>
            {nobody.length > 0 && (
              <span className="text-sm text-rose-300">Pick an account first for {nobody.join(', ')}.</span>
            )}
          </div>
        </>
      )}
    </div>
  )
}
