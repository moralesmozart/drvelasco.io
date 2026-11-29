import { Fragment, type ReactNode } from 'react'

/**
 * Tiny, safe markdown for legal pages: # / ## / ### headings, "- " and "1. " lists,
 * **bold**, [text](https://… or #/…) links, blank line = new paragraph.
 * Everything is rendered as React text (never as HTML), so pasted content can't inject code.
 */
function inline(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = []
  const re = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g
  let last = 0
  let m: RegExpExecArray | null
  let i = 0
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index))
    if (m[1] !== undefined) out.push(<strong key={`${key}-b${i++}`} className="font-semibold text-slate-900">{m[1]}</strong>)
    else {
      const href = m[3]
      const safe = /^(https?:\/\/|#\/|mailto:)/i.test(href)
      out.push(safe
        ? <a key={`${key}-a${i++}`} href={href} target={href.startsWith('#') ? undefined : '_blank'} rel="noopener noreferrer" className="font-medium text-brand-700 underline underline-offset-2">{m[2]}</a>
        : m[2])
    }
    last = re.lastIndex
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

export function Markdown({ source, className }: { source: string; className?: string }) {
  const blocks: ReactNode[] = []
  const lines = source.replace(/\r\n/g, '\n').split('\n')
  let para: string[] = []
  let list: { ordered: boolean; items: string[] } | null = null

  const flushPara = () => {
    if (para.length) blocks.push(<p key={`p${blocks.length}`} className="leading-relaxed">{inline(para.join(' '), `p${blocks.length}`)}</p>)
    para = []
  }
  const flushList = () => {
    if (!list) return
    const k = `l${blocks.length}`
    const items = list.items.map((it, i) => <li key={i} className="pl-1 leading-relaxed">{inline(it, `${k}-${i}`)}</li>)
    blocks.push(list.ordered
      ? <ol key={k} className="list-decimal space-y-1.5 pl-6 marker:font-semibold marker:text-brand-600">{items}</ol>
      : <ul key={k} className="list-disc space-y-1.5 pl-6 marker:text-brand-500">{items}</ul>)
    list = null
  }

  for (const raw of lines) {
    const line = raw.trim()
    const h = /^(#{1,3})\s+(.*)$/.exec(line)
    const ul = /^[-*•]\s+(.*)$/.exec(line)
    const ol = /^\d+[.)]\s+(.*)$/.exec(line)
    if (!line) { flushPara(); flushList(); continue }
    if (h) {
      flushPara(); flushList()
      const k = `h${blocks.length}`
      const level = h[1].length
      const cls = level === 1 ? 'text-2xl font-bold' : level === 2 ? 'mt-4 text-xl font-semibold' : 'mt-2 text-lg font-semibold'
      blocks.push(<Fragment key={k}>{level === 1 ? <h2 className={`${cls} tracking-tight text-slate-900`}>{inline(h[2], k)}</h2> : <h3 className={`${cls} tracking-tight text-slate-900`}>{inline(h[2], k)}</h3>}</Fragment>)
      continue
    }
    if (ul || ol) {
      flushPara()
      const ordered = !!ol
      if (!list || list.ordered !== ordered) { flushList(); list = { ordered, items: [] } }
      list.items.push((ul ?? ol)![1])
      continue
    }
    flushList()
    para.push(line)
  }
  flushPara(); flushList()
  return <div className={`space-y-4 text-[15px] text-slate-700 ${className ?? ''}`}>{blocks}</div>
}
