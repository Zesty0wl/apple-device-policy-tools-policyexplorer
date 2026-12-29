import Link from 'next/link'
import type { Related } from '@/lib/related'

const GROUPS: Array<{ name: keyof Related; heading: string }> = [
  { name: 'together', heading: 'Often needed with it' },
  { name: 'uses', heading: 'Can use' },
  { name: 'usedBy', heading: 'Used by' },
  { name: 'mentions', heading: 'Apple also mentions' },
  { name: 'mentionedBy', heading: 'Mentioned by' },
]
const SETTINGS_SHOWN = 2

/** The last part of each setting's path, or the whole path if two would look the same. */
function shortNames(settings: string[]): string[] {
  const last = settings.map(s => s.split('.').at(-1)!)
  return settings.map((s, i) => (last.filter(l => l === last[i]).length > 1 ? s : last[i]!))
}

export default function RelatedPolicies({ related, branch, settings }: { related: Related; branch: string; /** The settings listed on this page, which can be linked to. */ settings: Set<string> }) {
  const groups = GROUPS.filter(g => related[g.name].length)
  if (!groups.length) return null
  const href = (id: string) => `/detail?type=${encodeURIComponent(id)}&branch=${encodeURIComponent(branch)}`
  return (
    <section id="related" aria-labelledby="related-heading" className="scroll-mt-20 rounded-lg border border-slate-300 bg-white p-4 shadow-sm sm:p-5">
      <h2 id="related-heading" className="text-lg font-semibold text-slate-900">Related policies</h2>
      <div className="mt-2 space-y-4">
        {groups.map(({ name, heading }) => (
          <div key={name}>
            <h3 className="text-sm font-medium text-slate-900">{heading}</h3>
            <ul className="mt-1 grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
              {related[name].map(p => (
                <li key={p.id} className="min-w-0 text-sm leading-6">
                  <Link href={href(p.id)} prefetch={false} className="inline-block py-0.5 font-medium text-indigo-700 underline decoration-indigo-300 underline-offset-2 hover:text-indigo-900">{p.title}</Link>
                  {p.deprecated && <span className="ml-1.5 text-xs text-red-800">Deprecated</span>}
                  {name === 'uses' && p.settings.length > 0 && (
                    <span className="block text-xs leading-5 text-slate-600">
                      in {p.settings.slice(0, SETTINGS_SHOWN).map((s, i) => <span key={s}>{i > 0 && ', '}{!settings.has(s) ? <span className="font-mono">{shortNames(p.settings)[i]}</span> : <a href={`#${encodeURIComponent(s)}`} title={s} className="font-mono underline decoration-slate-300 underline-offset-2 [overflow-wrap:anywhere] hover:text-indigo-700">{shortNames(p.settings)[i]}</a>}</span>)}
                      {p.settings.length > SETTINGS_SHOWN && ` and ${p.settings.length - SETTINGS_SHOWN} more`}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  )
}
