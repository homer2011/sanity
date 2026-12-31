// Shows the rules an admin wrote in the Builder. Plain text with a few marks:
//   # Heading        starts a new block on the page
//   ## Smaller heading
//   - Point          two spaces in front of the - for a point below another point
//   1. Point         a numbered list
//   **bold**         [text](https://link)       ![text below](https://picture)
// Everything becomes normal React elements, so typed HTML is shown as text and never runs.

const isUrl = (s) => /^https?:\/\/[^\s<>"]+$/i.test(s)

export function parseRules(text) {
  const blocks = []
  let gap = true // a new paragraph after an empty line
  for (const raw of (text || '').split('\n')) {
    const line = raw.replace(/\t/g, '  ').trimEnd()
    const last = blocks[blocks.length - 1]
    let m
    if (!line.trim()) {
      gap = true
      continue
    }
    if ((m = line.match(/^\s*(#{1,2})\s+(.+)$/))) {
      blocks.push({ type: m[1].length === 1 ? 'heading' : 'subheading', text: m[2] })
    } else if ((m = line.match(/^\s*!\[([^\]]*)\]\(([^)\s]+)\)$/)) && isUrl(m[2])) {
      blocks.push({ type: 'picture', text: m[1], url: m[2] })
    } else if ((m = line.match(/^(\s*)(?:[-*•]|(\d+)[.)])\s+(.+)$/))) {
      const item = { depth: Math.floor(m[1].length / 2), number: m[2] || null, text: m[3] }
      if (last?.type === 'list') last.items.push(item)
      else blocks.push({ type: 'list', items: [item] })
    } else if (!gap && last?.type === 'list') {
      last.items[last.items.length - 1].text += `\n${line.trim()}`
    } else if (!gap && last?.type === 'text') {
      last.text += `\n${line.trim()}`
    } else {
      blocks.push({ type: 'text', text: line.trim() })
    }
    gap = false
  }
  return blocks
}

const headingId = (i) => `rule-${i}`

function Inline({ text }) {
  return text
    .split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)\s]+\)|https?:\/\/[^\s<>"]+[^\s<>".,;:!?)])/g)
    .map((part, i) => {
      if (/^\*\*[^*]+\*\*$/.test(part)) return <strong key={i} className="text-white">{part.slice(2, -2)}</strong>
      const link = part.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/)
      const url = link ? link[2] : part
      if (!isUrl(url)) return part
      return (
        <a key={i} href={url} target="_blank" rel="noopener noreferrer" className="text-sn-cyan hover:underline break-words">
          {link ? link[1] : part}
        </a>
      )
    })
}

// The points of a list, with the points below a point inside it
function Points({ items, sub = false }) {
  const top = items[0].depth
  const points = []
  for (const item of items) {
    if (item.depth > top && points.length) points[points.length - 1].below.push(item)
    else points.push({ ...item, below: [] })
  }
  const List = points[0].number ? 'ol' : 'ul'
  return (
    <List className={sub ? 'mt-2 pl-4 space-y-1.5 border-l-2 border-sn-line-strong' : 'space-y-3'}>
      {points.map((p, i) => (
        <li key={i} className="flex gap-3">
          <span aria-hidden={!p.number} className={`shrink-0 ${sub ? 'text-slate-400' : 'text-sn-cyan'} ${p.number ? 'font-bold' : ''}`}>
            {p.number ? `${p.number}.` : sub ? '–' : '•'}
          </span>
          <div className="min-w-0 flex-1">
            <span className="whitespace-pre-line">
              <Inline text={p.text} />
            </span>
            {p.below.length > 0 && <Points items={p.below} sub />}
          </div>
        </li>
      ))}
    </List>
  )
}

function Block({ block: b }) {
  if (b.type === 'subheading') return <h3 className="text-lg font-bold text-white pt-2">{b.text}</h3>
  if (b.type === 'picture') {
    return (
      <figure>
        <img src={b.url} alt={b.text} loading="lazy" referrerPolicy="no-referrer" className="max-w-full max-h-[28rem]" />
        {b.text && <figcaption className="mt-1 text-sm text-slate-400">{b.text}</figcaption>}
      </figure>
    )
  }
  if (b.type === 'list') return <Points items={b.items} />
  return (
    <p className="whitespace-pre-line">
      <Inline text={b.text} />
    </p>
  )
}

// page: every heading gets a block of its own, with links to them. Without it (the preview in the Builder) there is only
// a line between them
export default function RulesText({ text, page = false }) {
  const sections = []
  for (const b of parseRules(text)) {
    if (b.type === 'heading') sections.push({ title: b.text, blocks: [] })
    else if (sections.length) sections[sections.length - 1].blocks.push(b)
    else sections.push({ title: null, blocks: [b] })
  }
  const links = page && sections.filter((s) => s.title).length > 2
  const body = (
    <div className={`min-w-0 text-slate-300 leading-relaxed ${page ? 'space-y-3' : 'space-y-6'}`}>
      {sections.map((s, i) => (
        <section
          key={i}
          id={page && s.title ? headingId(i) : undefined}
          className={page ? 'sn-card p-5 sm:p-6 scroll-mt-20' : i > 0 ? 'pt-6 border-t border-sn-line' : ''}
        >
          {s.title && <h2 className="sn-section-title">{s.title}</h2>}
          {s.blocks.length > 0 && (
            <div className={`space-y-4 ${s.title ? 'mt-4' : ''}`}>
              {s.blocks.map((b, j) => (
                <Block key={j} block={b} />
              ))}
            </div>
          )}
        </section>
      ))}
    </div>
  )
  if (!links) return body
  return (
    <div className="lg:grid lg:grid-cols-[12rem_minmax(0,1fr)] lg:gap-10">
      <nav aria-label="Contents" className="mb-6 lg:mb-0 lg:sticky lg:top-24 self-start flex flex-wrap lg:flex-col gap-x-5">
        {sections.map(
          (s, i) =>
            s.title && (
              <a key={i} href={`#${headingId(i)}`} className="py-1.5 font-semibold text-sn-cyan hover:underline">
                {s.title}
              </a>
            ),
        )}
      </nav>
      {body}
    </div>
  )
}
