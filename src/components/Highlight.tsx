import { searchWords } from '@/lib/policyFilter'

/** Marks every searched-for word in some text. A hyphen inside the word doesn't matter, as in the search itself. */
export default function Highlight({ text, query }: { text: string; query?: string }) {
  const words = query ? searchWords(query).filter(w => w.length > 1) : []
  if (!words.length || !text) return <>{text}</>
  const pattern = words
    .sort((a, b) => b.length - a.length)
    .map(w => [...w].map(c => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('-?'))
    .join('|')
  return (
    <>
      {text.split(new RegExp(`(${pattern})`, 'gi')).map((part, i) =>
        i % 2 ? <mark key={i} className="rounded-sm bg-amber-200/70 text-inherit">{part}</mark> : part)}
    </>
  )
}
