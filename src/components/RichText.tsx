import { parseBlocks, parseInline } from '@/lib/richText'
import Highlight from './Highlight'

function InlineText({ text, query }: { text: string; query?: string }) {
  return (
    <>
      {parseInline(text).map((part, i) => {
        const content = <Highlight text={part.text} query={query} />
        if (part.type === 'code') return <code key={i} className="rounded bg-slate-100 px-1 py-px font-mono text-[0.92em] text-slate-800 [overflow-wrap:anywhere]">{content}</code>
        if (part.type === 'bold') return <strong key={i} className="font-semibold text-slate-800">{content}</strong>
        if (part.type === 'link') return <a key={i} href={part.href} target="_blank" rel="noopener noreferrer" className="text-indigo-700 underline underline-offset-2 hover:text-indigo-900">{content}</a>
        return <span key={i}>{content}</span>
      })}
    </>
  )
}

/** Apple's descriptions, with their lists, callouts, tables and code laid out properly. */
export default function RichText({ text, query, className = '' }: { text: string; query?: string; className?: string }) {
  return (
    <div className={`space-y-2 [overflow-wrap:anywhere] ${className}`}>
      {parseBlocks(text).map((block, i) => {
        switch (block.type) {
          case 'p': return <p key={i}><InlineText text={block.text} query={query} /></p>
          case 'note': return <p key={i} className="rounded-md bg-slate-100 px-3 py-2 text-slate-700"><InlineText text={block.text} query={query} /></p>
          case 'code': return <pre key={i} tabIndex={0} className="overflow-x-auto rounded-md bg-slate-900 p-3 font-mono text-xs text-slate-100">{block.text}</pre>
          case 'list': {
            const List = block.ordered ? 'ol' : 'ul'
            return (
              <List key={i} className={`space-y-1 pl-5 ${block.ordered ? 'list-decimal' : 'list-disc'} marker:text-slate-400`}>
                {block.items.map((item, n) => <li key={n} className={item.level ? 'ml-5' : ''}><InlineText text={item.text} query={query} /></li>)}
              </List>
            )
          }
          case 'table': return (
            <div key={i} className="overflow-x-auto" tabIndex={0}>
              <table className="w-full min-w-[32rem] text-left text-sm">
                <thead><tr>{block.head.map((h, n) => <th key={n} scope="col" className="border-b border-slate-300 py-1.5 pr-4 font-medium text-slate-700"><InlineText text={h} /></th>)}</tr></thead>
                <tbody>{block.rows.map((row, r) => <tr key={r}>{row.map((c, n) => <td key={n} className="border-b border-slate-100 py-1.5 pr-4 align-top"><InlineText text={c} query={query} /></td>)}</tr>)}</tbody>
              </table>
            </div>
          )
        }
      })}
    </div>
  )
}
