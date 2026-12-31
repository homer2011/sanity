import { normRsn, rsnsOf } from '../lib/draft.js'

const SLOTS = [['mainRSN', 'main'], ['altRSN', 'alt'], ['alt2RSN', 'alt 2']]

/** The account a player plays the bingo on, picked from the accounts set with /changersn. */
export default function RsnSelect({ member, onChange }) {
  const accounts = rsnsOf(member)
  const picked = accounts.find((a) => normRsn(a) === normRsn(member.rsn))
  const strange = !!member.rsn && !picked // imported or typed before, and on none of the accounts
  const slot = (rsn) => SLOTS.find(([k]) => member[k] === rsn)?.[1]
  return (
    <>
      <select
        value={picked ?? member.rsn ?? ''}
        onChange={(e) => onChange(e.target.value)}
        aria-label={`Account of ${member.displayName}`}
        className={`w-44 p-1 text-xs sn-field ${strange ? 'text-rose-300' : 'text-amber-400'}`}
      >
        {!member.rsn && <option value="">{accounts.length ? 'Pick an account' : 'No accounts set'}</option>}
        {strange && <option value={member.rsn}>{member.rsn}</option>}
        {accounts.map((a) => (
          <option key={a} value={a}>
            {a} ({slot(a)})
          </option>
        ))}
      </select>
      {strange && (
        <span className="text-xs text-rose-300">
          Not on this player&apos;s accounts
        </span>
      )}
    </>
  )
}
