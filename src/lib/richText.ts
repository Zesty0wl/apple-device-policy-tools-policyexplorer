// The small part of Markdown that Apple's descriptions use: paragraphs, lists, callouts, tables and code blocks.

export type Block =
  | { type: 'p'; text: string }
  | { type: 'list'; ordered: boolean; items: Array<{ text: string; level: number }> }
  | { type: 'note'; text: string }
  | { type: 'code'; text: string }
  | { type: 'table'; head: string[]; rows: string[][] }

export type Inline = { type: 'text' | 'code' | 'bold' | 'link'; text: string; href?: string }

const LIST = /^(\s*)(?:([-*])|\d+\.)\s*(?=\S)(.*)$/
const cells = (line: string) => line.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim())

export function parseBlocks(source: string): Block[] {
  const blocks: Block[] = []
  const lines = source.replace(/\r/g, '').split('\n')
  let paragraph: string[] = []
  const flush = () => {
    if (paragraph.length) blocks.push({ type: 'p', text: paragraph.join(' ') })
    paragraph = []
  }
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!
    if (!line.trim()) { flush(); continue }
    if (line.startsWith('```')) {
      flush()
      const code: string[] = []
      while (++i < lines.length && !lines[i]!.startsWith('```')) code.push(lines[i]!)
      blocks.push({ type: 'code', text: code.join('\n') })
      continue
    }
    if (line.trim().startsWith('|') && /^\s*\|?[\s:|-]+$/.test(lines[i + 1] ?? '')) {
      flush()
      const rows: string[][] = []
      const head = cells(line)
      for (i += 2; i < lines.length && lines[i]!.trim().startsWith('|'); i++) rows.push(cells(lines[i]!))
      i--
      blocks.push({ type: 'table', head, rows })
      continue
    }
    if (line.trimStart().startsWith('>')) {
      flush()
      const note: string[] = []
      for (; i < lines.length && lines[i]!.trimStart().startsWith('>'); i++) note.push(lines[i]!.trimStart().slice(1).trim())
      i--
      blocks.push({ type: 'note', text: note.filter(Boolean).join(' ') })
      continue
    }
    const item = line.startsWith('**') ? null : line.match(LIST)
    if (item) {
      flush()
      const last = blocks.at(-1)
      const ordered = !item[2]
      const entry = { text: item[3]!, level: Math.min(Math.floor(item[1]!.length / 2), 2) }
      if (last?.type === 'list' && (last.ordered === ordered || entry.level > 0)) last.items.push(entry)
      else blocks.push({ type: 'list', ordered, items: [entry] })
      continue
    }
    const last = blocks.at(-1)
    // An indented line carries on the list item above it.
    if (!paragraph.length && last?.type === 'list' && /^\s/.test(line) && lines[i - 1]?.trim()) last.items.at(-1)!.text += ` ${line.trim()}`
    else paragraph.push(line.trim())
  }
  flush()
  return blocks
}

export function parseInline(text: string): Inline[] {
  const parts: Inline[] = []
  let at = 0
  for (const m of text.matchAll(/`([^`]+)`|\*\*([^*]+)\*\*|\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g)) {
    if (m.index > at) parts.push({ type: 'text', text: text.slice(at, m.index) })
    if (m[1] !== undefined) parts.push({ type: 'code', text: m[1] })
    else if (m[2] !== undefined) parts.push({ type: 'bold', text: m[2] })
    else parts.push({ type: 'link', text: m[3]!, href: m[4] })
    at = m.index + m[0].length
  }
  if (at < text.length) parts.push({ type: 'text', text: text.slice(at) })
  return parts
}

/** The same text without any marks, for page descriptions. */
export const plainText = (source: string): string =>
  parseInline(source.replace(/\s+/g, ' ').trim()).map(p => p.text).join('')
