// Loading shimmer, error and empty states in the main site's style.
export function Loading() {
  return (
    <div className="sn-card max-w-3xl mx-auto mt-4" role="status">
      <div className="sn-skeleton" aria-hidden="true">
        <span></span>
        <span></span>
        <span></span>
        <span></span>
        <span></span>
      </div>
      <span className="sr-only">Loading…</span>
    </div>
  )
}

export function ErrorBox({ message }) {
  return (
    <div className="sn-card max-w-3xl mx-auto mt-4 text-center" style={{ '--sn-accent': 'var(--sn-rose)' }}>
      <p className="sn-label text-rose-300">Something went wrong</p>
      <p className="mt-2 text-rose-200">{message}</p>
    </div>
  )
}

export function Empty({ message = 'No data' }) {
  return <div className="py-8 text-center text-sn-faint">{message}</div>
}
