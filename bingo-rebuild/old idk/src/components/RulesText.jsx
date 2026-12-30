// Shows the rules an admin wrote in the Builder. Plain text with a few marks:
//   # Heading        ## Smaller heading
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

export default function RulesText({ text, contents = false }) {
  const blocks = parseRules(text)
  const headings = blocks.map((b, i) => ({ ...b, i })).filter((b) => b.type === 'heading')
  return (
    <div className="space-y-4 text-slate-300 leading-relaxed">
      {contents && headings.length > 2 && (
        <nav aria-label="Contents" className="flex flex-wrap gap-x-5 gap-y-2 pb-4 border-b border-sn-line">
          {headings.map((h) => (
            <a key={h.i} href={`#${headingId(h.i)}`} className="text-sn-cyan hover:underline">
              {h.text}
            </a>
          ))}
        </nav>
      )}
      {blocks.map((b, i) => {
        if (b.type === 'heading') {
          return (
            <h2 key={i} id={contents ? headingId(i) : undefined} className="sn-section-title pt-5 scroll-mt-28">
              {b.text}
            </h2>
          )
        }
        if (b.type === 'subheading') return <h3 key={i} className="text-lg font-bold text-white pt-2">{b.text}</h3>
        if (b.type === 'picture') {
          return (
            <figure key={i}>
              <img src={b.url} alt={b.text} loading="lazy" referrerPolicy="no-referrer" className="max-w-full max-h-[28rem]" />
              {b.text && <figcaption className="mt-1 text-sm text-slate-400">{b.text}</figcaption>}
            </figure>
          )
        }
        if (b.type === 'list') {
          return (
            <ul key={i} className="space-y-2">
              {b.items.map((item, j) => (
                <li key={j} className="flex gap-3 whitespace-pre-line" style={{ marginLeft: `${Math.min(item.depth, 4) * 1.5}rem` }}>
                  <span aria-hidden={!item.number} className="text-sn-cyan shrink-0">
                    {item.number ? `${item.number}.` : '•'}
                  </span>
                  <span className="min-w-0">
                    <Inline text={item.text} />
                  </span>
                </li>
              ))}
            </ul>
          )
        }
        return (
          <p key={i} className="whitespace-pre-line">
            <Inline text={b.text} />
          </p>
        )
      })}
    </div>
  )
}
