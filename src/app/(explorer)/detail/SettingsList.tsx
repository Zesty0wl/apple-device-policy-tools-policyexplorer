'use client'

import { memo, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { Search, X } from 'lucide-react'
import CopyButton from '@/components/CopyButton'
import Highlight from '@/components/Highlight'
import RichText from '@/components/RichText'
import { commonKeys, normalise, searchWords } from '@/lib/policyFilter'
import type { SettingRow } from '@/lib/policyRows'

type Show = 'all' | 'required' | 'supervised' | 'new' | 'deprecated'

interface Props {
  rows: SettingRow[]
  policy: string
  initialSearch: string
  initialShow: string
  initialOS: string
}

const matchesShow: Record<Show, (r: SettingRow) => boolean> = {
  all: () => true,
  required: r => r.required,
  supervised: r => r.supervised,
  new: r => !!r.newIn,
  deprecated: r => !!(r.deprecatedIn || r.removedIn),
}
const SHOW_LABELS: Record<Show, string> = { all: 'All', required: 'Required', supervised: 'Supervised', new: 'New', deprecated: 'Deprecated' }

const matchesWords = (row: SettingRow, words: string[]) => {
  const text = normalise([row.id, row.title, row.content, ...row.rules.flatMap(r => r.values)].join('\n'))
  return words.every(w => text.includes(w))
}

export default function SettingsList({ rows, policy, initialSearch, initialShow, initialOS }: Props) {
  // Words from the policy list only carry over if they match something here: "restrictions" finds the policy, not a setting.
  const [search, setSearch] = useState(() => {
    const words = searchWords(initialSearch)
    return words.length && (commonKeys(policy, initialSearch).length || rows.some(r => matchesWords(r, words))) ? initialSearch : ''
  })
  const [show, setShow] = useState<Show>(() =>
    initialShow in matchesShow && rows.some(matchesShow[initialShow as Show]) ? (initialShow as Show) : 'all')
  const platforms = useMemo(() => [...new Set(rows.flatMap(r => r.platforms.map(p => p.os)))], [rows])
  const [os, setOS] = useState(platforms.some(p => p === initialOS) ? initialOS : '')
  const query = useDeferredValue(search)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test((e.target as HTMLElement).tagName)) return
      e.preventDefault()
      input.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const { visible, matched } = useMemo(() => {
    const words = searchWords(query)
    const byName = commonKeys(policy, query)
    const visible = new Set<string>()
    let matched = 0
    for (const row of rows) {
      if (os && !row.platforms.some(p => p.os === os)) continue
      if (!matchesShow[show](row) || !(matchesWords(row, words) || byName.includes(row.id))) continue
      matched++
      visible.add(row.id)
      for (const parent of row.parents) visible.add(parent)
    }
    return { visible, matched }
  }, [rows, query, show, os, policy])

  // A link to one setting must work even if a filter would hide it. The highlight is ours and not :target's, because
  // browsers don't update :target when the page changes without loading.
  const [target, setTarget] = useState('')
  const scrollTo = useRef('')
  useEffect(() => {
    const reveal = () => {
      const id = decodeURIComponent(location.hash.slice(1))
      if (!rows.some(r => r.id === id)) return
      setSearch(''); setShow('all'); setOS(''); setTarget(id)
      scrollTo.current = id
    }
    reveal()
    window.addEventListener('hashchange', reveal)
    return () => window.removeEventListener('hashchange', reveal)
  }, [rows])
  // Scroll once nothing is hidden: until then, rows above it can still appear and push it down.
  useEffect(() => {
    if (!scrollTo.current || visible.size < rows.length) return
    const id = scrollTo.current
    scrollTo.current = ''
    const timer = setTimeout(() => document.getElementById(id)?.scrollIntoView())
    return () => clearTimeout(timer)
  }, [target, visible, rows])

  const options = (Object.keys(SHOW_LABELS) as Show[]).map(value => ({ value, count: rows.filter(matchesShow[value]).length }))
    .filter(o => o.value === 'all' || o.count > 0)
  const filtered = matched !== rows.length
  const clear = () => { setSearch(''); setShow('all'); setOS('') }

  return (
    <section id="settings" aria-labelledby="settings-heading" className="scroll-mt-20 rounded-lg border border-slate-300 bg-white shadow-sm">
      <div className="flex items-baseline justify-between gap-4 px-4 pb-1 pt-4 sm:px-5 sm:pt-5">
          <h2 id="settings-heading" className="text-lg font-semibold text-slate-900">Settings</h2>
          <p role="status" className="text-sm tabular-nums text-slate-600">
            {filtered ? `${matched} of ${rows.length}` : rows.length}
          </p>
      </div>
      {/* Stays on screen. On phones the menus come first and slide under the header, leaving only the search box. */}
      <div className="sticky top-1 z-20 border-b border-slate-200 bg-white px-4 py-2 sm:top-14 sm:px-5 sm:py-3">
        {rows.length > 5 && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative order-last min-w-0 flex-1 basis-full sm:order-first sm:basis-60">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
              <input
                ref={input}
                type="search"
                aria-label="Search these settings"
                placeholder="Search these settings"
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="min-h-10 w-full rounded-md border border-slate-300 bg-white pl-9 pr-9 text-base placeholder:text-slate-500 sm:text-sm [&::-webkit-search-cancel-button]:hidden"
              />
              {search && (
                <button type="button" aria-label="Clear search" onClick={() => setSearch('')} className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded text-slate-500 hover:bg-slate-100 hover:text-slate-900">
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
            {options.length > 1 && (
              <select aria-label="Which settings to show" value={show} onChange={e => setShow(e.target.value as Show)} className="min-h-10 min-w-0 flex-1 basis-0 rounded-md border border-slate-300 bg-white py-1.5 pl-3 pr-8 text-sm sm:flex-none sm:basis-auto">
                {options.map(o => <option key={o.value} value={o.value}>{o.value === 'all' ? 'All settings' : `${SHOW_LABELS[o.value]} (${o.count})`}</option>)}
              </select>
            )}
            {platforms.length > 1 && (
              <select aria-label="Platform" value={os} onChange={e => setOS(e.target.value)} className="min-h-10 min-w-0 flex-1 basis-0 rounded-md border border-slate-300 bg-white py-1.5 pl-3 pr-8 text-sm sm:flex-none sm:basis-auto">
                <option value="">All platforms</option>
                {platforms.map(p => <option key={p}>{p}</option>)}
              </select>
            )}
          </div>
        )}
      </div>

      {rows.length === 0 && <p className="p-6 text-sm text-slate-600">This policy has no settings of its own. Installing it is enough.</p>}
      {rows.length > 0 && matched === 0 && (
        <div className="p-8 text-center text-sm text-slate-600">
          <p>No settings match.</p>
          <button type="button" onClick={clear} className="mt-2 min-h-9 font-medium text-indigo-700 underline underline-offset-2 hover:text-indigo-900">Show all {rows.length}</button>
        </div>
      )}
      <ul className="divide-y divide-slate-200">
        {rows.map(row => visible.has(row.id) && <Setting key={row.id} row={row} query={query} policy={policy} target={row.id === target} />)}
      </ul>
    </section>
  )
}

const Setting = memo(function Setting({ row, query, policy, target }: { row: SettingRow; query: string; policy: string; target: boolean }) {
  const depth = Math.min(row.parents.length, 4)
  const link = () => `${location.href.split('#')[0]}#${encodeURIComponent(row.id)}`
  return (
    <li id={row.id} className={`scroll-mt-32 [contain-intrinsic-size:auto_120px] [content-visibility:auto] px-4 py-4 sm:px-5 ${target ? 'bg-indigo-50' : ''}`}>
      <div className="flex">
        {depth > 0 && <div aria-hidden="true" className="flex shrink-0">{Array.from({ length: depth }, (_, i) => <span key={i} className="-my-4 mr-3 w-px bg-slate-200 sm:mr-5" />)}</div>}
        <div className="min-w-0 flex-1 gap-8 lg:grid lg:grid-cols-[minmax(0,1fr)_17rem]">
          <div className="min-w-0">
            <div className="flex items-start gap-1">
              <h3 className="min-w-0 font-mono text-sm font-semibold leading-7 text-slate-900 [overflow-wrap:anywhere]">
                {row.parents.length > 0 && <span className="sr-only">{row.parents.at(-1)}, </span>}
                <Highlight text={row.key} query={query} />
              </h3>
              {row.isItem && <span className="ml-1 self-center text-xs text-slate-600">each item</span>}
              {row.key !== 'ANY' && !row.isItem && <CopyButton text={row.key} label={`Copy ${row.key}`} event={{ policy, what: 'key' }} />}
              <CopyButton icon="link" text={link} label={`Copy a link to ${row.key}`} event={{ policy, what: 'link' }} />
            </div>
            {row.title && <p className="text-sm font-medium text-slate-700"><Highlight text={row.title} query={query} /></p>}
            {row.content && <RichText text={row.content} query={query} className="mt-1 max-w-prose text-sm leading-6 text-slate-600" />}
            {row.rules.length > 0 && (
              <dl className="mt-2 space-y-1.5 text-sm">
                {row.rules.map(rule => (
                  <div key={rule.label} className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                    <dt className="text-slate-600">{rule.label}:</dt>
                    <dd className="flex min-w-0 flex-wrap gap-1">
                      {rule.values.map(v => rule.label === 'If set more than once'
                        ? <span key={v} className="text-slate-800">{v}</span>
                        : <code key={v} className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-800 [overflow-wrap:anywhere]"><Highlight text={v} query={query} /></code>)}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
          <div className="mt-3 space-y-2 text-sm text-slate-600 lg:mt-1">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-medium text-slate-800">{row.type}</span>
              {row.required && <Badge tone="strong">Required</Badge>}
              {row.newIn && <Badge tone="new">New in {row.newIn}</Badge>}
              {row.removedIn && <Badge tone="removed">Removed in {row.removedIn}</Badge>}
              {row.deprecatedIn && <Badge tone="deprecated">Deprecated in {row.deprecatedIn}</Badge>}
            </p>
            {row.default !== undefined && <p>Default: <code className="font-mono text-xs text-slate-800 [overflow-wrap:anywhere]">{row.default}</code></p>}
            {row.sameAs === 'policy' && <p>Same platforms as the policy</p>}
            {!row.sameAs && (
              <p className="flex flex-wrap gap-x-3">
                {row.platforms.length ? row.platforms.map(p => (
                  <span key={p.os} className="whitespace-nowrap">{p.os} {p.introduced}{p.removed ? ` until ${p.removed}` : '+'}</span>
                )) : 'Not available on any current platform'}
              </p>
            )}
            {row.sameAs !== 'parent' && row.needs.length > 0 && <ul className="space-y-0.5">{row.needs.map(n => <li key={n} className="font-medium text-slate-800">{n}</li>)}</ul>}
          </div>
        </div>
      </div>
    </li>
  )
})

const TONES = {
  strong: 'border-slate-700 bg-slate-700 text-white',
  new: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  removed: 'border-red-700 bg-red-700 text-white',
  deprecated: 'border-red-200 bg-red-50 text-red-800',
}
function Badge({ tone, children }: { tone: keyof typeof TONES; children: React.ReactNode }) {
  return <span className={`inline-flex rounded border px-1.5 py-0.5 text-xs font-medium ${TONES[tone]}`}>{children}</span>
}
