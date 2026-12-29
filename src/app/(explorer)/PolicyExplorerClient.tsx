'use client'

import { notAPolicy } from '@/lib/commonNames'
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, Search, X } from 'lucide-react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import Highlight from '@/components/Highlight'
import { track } from '@/lib/analytics'
import { PLATFORMS } from '@/lib/availability'
import { filterPolicies, getMatchingKeys, isRemoved, resolveSearch } from '@/lib/policyFilter'
import { filterOptions, filterQuery, MATCHES_SHOWN, readFilters, withIndex, type InitialMatches, type ListFilters, type SearchIndex } from '@/lib/policyList'
import type { PolicySummary } from '@/lib/policyTypes'
import { BASE_PATH } from '@/lib/site'
import { OS_ICONS } from '@/lib/utils'

interface Props {
  list: PolicySummary[]
  matches: InitialMatches | null
  availableBranches: string[]
  branch: string
  ready: boolean
}

type Column = 'title' | 'type' | 'settings' | 'status'
type Sort = { column: Column; descending: boolean } | null

const isDDM = (p: PolicySummary) => p.category.includes('Declarative')
const statusOf = (p: PolicySummary) => (isRemoved(p) ? 'Removed' : p.isDeprecated ? 'Deprecated' : p.isNew ? 'New' : p.keys.some(k => k.isNew) ? 'New settings' : '')
const STATUS_ORDER = ['New', 'New settings', 'Deprecated', 'Removed', '']
const compare: Record<Column, (a: PolicySummary, b: PolicySummary) => number> = {
  title: (a, b) => a.title.localeCompare(b.title),
  type: (a, b) => Number(isDDM(a)) - Number(isDDM(b)),
  settings: (a, b) => (a.settingCount ?? 0) - (b.settingCount ?? 0),
  status: (a, b) => STATUS_ORDER.indexOf(statusOf(a)) - STATUS_ORDER.indexOf(statusOf(b)),
}

/** The policy last opened from the list, so that going back returns keyboard focus to it. */
let opened: string | null = null

export default function PolicyExplorerClient({ list, matches, availableBranches, branch, ready }: Props) {
  const router = useRouter()
  const params = useSearchParams()
  const [filters, setFilters] = useState<ListFilters>(() => readFilters(name => params.get(name)))
  const [sort, setSort] = useState<Sort>(null)
  const [index, setIndex] = useState<SearchIndex | null>(null)
  const [indexState, setIndexState] = useState<'idle' | 'loading' | 'failed'>('idle')
  const input = useRef<HTMLInputElement>(null)
  const typed = useDeferredValue(filters.search.trim())

  const loadIndex = useCallback(async () => {
    if (index || indexState === 'loading') return
    setIndexState('loading')
    try {
      const response = await fetch(`${BASE_PATH}/api/search-index?branch=${encodeURIComponent(branch)}`)
      if (!response.ok) throw new Error(String(response.status))
      setIndex(await response.json() as SearchIndex)
      setIndexState('idle')
    } catch {
      setIndexState('failed')
    }
  }, [index, indexState, branch])

  // Keep the address up to date, so it can be shared and the Back button returns to the same results.
  const written = useRef(params.toString())
  useEffect(() => {
    const timer = setTimeout(() => {
      const next = filterQuery(filters, branch).toString()
      if (next === written.current) return
      written.current = next
      window.history.replaceState(null, '', `${BASE_PATH}${next ? `?${next}` : ''}`)
    }, 250)
    return () => clearTimeout(timer)
  }, [filters, branch])
  // Follow the address when something else changes it, such as the "Policies" link in the header.
  useEffect(() => {
    const now = params.toString()
    if (now === written.current) return
    written.current = now
    setFilters(readFilters(name => params.get(name)))
  }, [params])

  useEffect(() => {
    if (opened) document.querySelector<HTMLElement>(`[data-policy="${CSS.escape(opened)}"]`)?.focus({ preventScroll: true })
    opened = null
  }, [])

  // "/" goes to the search box, as on most reference sites.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test(target.tagName) || target.isContentEditable) return
      e.preventDefault()
      input.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const policies = useMemo(() => (index ? withIndex(list, index) : list), [list, index])
  // Until the setting text has loaded, a search from the address uses the server's answer.
  const served = !index && matches && typed === matches.term.trim() ? matches : null

  // What's searched for: corrected if what was typed finds nothing.
  const query = useMemo(() => (served ? served.used : index ? resolveSearch(policies, typed) : typed), [served, index, policies, typed])

  // Going back to a search brings back the page as it first loaded, which may not have the server's answer to it.
  const incomplete = !!query && !index && !served
  useEffect(() => {
    if (incomplete && indexState === 'idle') loadIndex()
  }, [incomplete, indexState, loadIndex])

  const results = useMemo(() => {
    const options = filterOptions({ ...filters, search: served ? '' : query })
    let found = filterPolicies(policies, options)
    if (served) {
      const order = new Map(served.ids.map((id, i) => [id, i]))
      found = found.filter(p => order.has(p.payloadType)).sort((a, b) => order.get(a.payloadType)! - order.get(b.payloadType)!)
    }
    if (!sort) return found
    const way = sort.descending ? -1 : 1
    return [...found].sort((a, b) => compare[sort.column](a, b) * way || compare.title(a, b))
  }, [policies, filters, query, served, sort])

  const userSearched = useRef(false)
  const lastTracked = useRef('')
  useEffect(() => {
    const term = query.toLowerCase()
    if (!userSearched.current || term.length < 2 || term === lastTracked.current || term.includes('@') || (!index && !served)) return
    const timer = setTimeout(() => {
      lastTracked.current = term
      track('Search', { query: term.slice(0, 60), results: results.length })
    }, 1500)
    return () => clearTimeout(timer)
  }, [query, results.length, index, served])

  const set = (change: Partial<ListFilters>) => setFilters(f => ({ ...f, ...change }))
  const toggle = <K extends 'os' | 'category' | 'status'>(name: K, value: ListFilters[K], off: ListFilters[K]) => {
    if (filters[name] !== value) track('Filter', { type: name, value })
    set({ [name]: filters[name] === value ? off : value })
  }
  const filtering = !!(filters.os || filters.category || filters.status !== 'all')
  const clear = () => { setFilters({ search: '', os: '', category: '', status: 'all' }); input.current?.focus() }

  const detail = (p: PolicySummary, key?: string) => {
    const q = filterQuery({ ...filters, search: query }, 'release')
    return `/detail?type=${encodeURIComponent(p.payloadType)}&branch=${encodeURIComponent(branch)}${q.size ? `&${q}` : ''}${key ? `#${encodeURIComponent(key)}` : ''}`
  }

  const sortBy = (column: Column) => setSort(s =>
    s?.column !== column ? { column, descending: column === 'settings' } : s.descending === (column === 'settings') ? { column, descending: !s.descending } : null)
  const header = (column: Column, label: string, className = '') => {
    const active = sort?.column === column
    const Icon = active && sort.descending ? ArrowDown : ArrowUp
    return (
      <th scope="col" aria-sort={active ? (sort.descending ? 'descending' : 'ascending') : undefined} className={`px-4 py-1.5 font-medium ${className}`}>
        <button type="button" onClick={() => sortBy(column)} className={`group -mx-1.5 inline-flex min-h-8 items-center gap-1 rounded px-1.5 hover:text-slate-900 ${column === 'settings' ? 'flex-row-reverse' : ''} ${active ? 'text-slate-900' : ''}`}>
          {label}
          <Icon aria-hidden="true" className={`h-3.5 w-3.5 ${active ? '' : 'opacity-0 group-hover:opacity-50'}`} />
        </button>
      </th>
    )
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Apple device management policies</h1>
        {availableBranches.length > 1 && (
          <label className="flex items-center gap-2 text-sm text-slate-600">
            Version
            <select
              value={branch}
              onChange={e => {
                track('Branch Change', { branch: e.target.value, page: 'explorer' })
                const next = filterQuery(filters, e.target.value).toString()
                router.push(`/${next ? `?${next}` : ''}`)
              }}
              className="min-h-9 rounded-md border border-slate-300 bg-white py-1 pl-3 pr-8 text-sm text-slate-900"
            >
              {availableBranches.map(b => <option key={b} value={b}>{b === 'release' ? 'Released' : `Pre-release: ${b.replace(/^seed_/, '')}`}</option>)}
            </select>
          </label>
        )}
      </div>

      <search className="mt-4 block rounded-lg border border-slate-300 bg-white p-3 shadow-sm sm:p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500" aria-hidden="true" />
          <input
            ref={input}
            type="search"
            aria-label="Search policies and settings"
            placeholder="Search policies and settings"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={filters.search}
            onFocus={loadIndex}
            onChange={e => { userSearched.current = true; loadIndex(); set({ search: e.target.value }) }}
            className="min-h-12 w-full rounded-md border border-slate-300 bg-white pl-11 pr-11 text-base text-slate-900 placeholder:text-slate-500 [&::-webkit-search-cancel-button]:hidden"
          />
          {filters.search
            ? <button type="button" aria-label="Clear search" onClick={() => { set({ search: '' }); input.current?.focus() }} className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded text-slate-500 hover:bg-slate-100 hover:text-slate-900"><X className="h-5 w-5" aria-hidden="true" /></button>
            : <kbd aria-hidden="true" className="absolute right-3.5 top-1/2 hidden -translate-y-1/2 rounded border border-slate-300 bg-slate-50 px-1.5 font-sans text-xs text-slate-600 md:block">/</kbd>}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
          <Group label="Platform">
            {PLATFORMS.map(os => {
              const Icon = OS_ICONS[os]
              return <Toggle key={os} on={filters.os === os} onClick={() => toggle('os', os, '')}><Icon className="hidden h-4 w-4 sm:block" aria-hidden="true" />{os}</Toggle>
            })}
          </Group>
          <Group label="Type">
            <Toggle on={filters.category === 'Configuration Profile'} onClick={() => toggle('category', 'Configuration Profile', '')}>MDM</Toggle>
            <Toggle on={filters.category === 'Declarative'} onClick={() => toggle('category', 'Declarative', '')}>DDM</Toggle>
          </Group>
          <Group label="Status">
            <Toggle on={filters.status === 'new'} onClick={() => toggle('status', 'new', 'all')}>New</Toggle>
            <Toggle on={filters.status === 'deprecated'} onClick={() => toggle('status', 'deprecated', 'all')}>Deprecated</Toggle>
          </Group>
          {filtering && <button type="button" onClick={clear} className="min-h-9 text-sm font-medium text-indigo-700 underline underline-offset-2 hover:text-indigo-900">Clear</button>}
        </div>
      </search>

      <div className="mb-2 mt-4 flex min-h-6 flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm text-slate-600">
        <p role="status">
          {query !== typed && <>Nothing matches “{typed}”. Showing results for <strong className="font-medium text-slate-900">{query}</strong>: </>}
          {results.length === list.length ? `${list.length} policies` : `${results.length} of ${list.length} policies`}
          {incomplete && indexState !== 'failed' && ', still loading settings…'}
        </p>
        {query && indexState === 'failed' && (
          <p role="alert" className="text-red-700">Settings couldn’t be loaded, so only policy names are searched. <button type="button" onClick={loadIndex} className="font-medium underline underline-offset-2">Try again</button></p>
        )}
      </div>

      {!ready ? (
        <Empty title="The data hasn’t loaded yet"><p>It’s fetched from Apple every hour. Please try again shortly.</p></Empty>
      ) : results.length === 0 && incomplete && indexState !== 'failed' ? (
        <Empty title="Searching settings…"><p>This takes a moment the first time.</p></Empty>
      ) : results.length === 0 ? (
        <Empty title={query ? `Nothing matches “${query}”` : 'No policies match these filters'}>
          <p>{notAPolicy(query) ?? (query ? 'Try fewer words, or part of a setting’s name, such as “AirDrop” or “passcode”.' : 'Try removing one.')}</p>
          <button type="button" onClick={clear} className="mt-3 min-h-9 rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:border-slate-400 hover:text-slate-900">Show all policies</button>
        </Empty>
      ) : (
        <div className="overflow-hidden rounded-lg border border-slate-300 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                {header('title', 'Policy')}
                {header('type', 'Type', 'hidden w-20 sm:table-cell')}
                <th scope="col" className="hidden w-64 px-4 py-1.5 font-medium md:table-cell">Platforms</th>
                {header('status', 'Status', 'hidden w-32 lg:table-cell')}
                {header('settings', 'Settings', 'hidden w-24 text-right sm:table-cell')}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {results.map(p => {
                const keys = served ? served.keys[p.payloadType] ?? [] : query ? getMatchingKeys(p, query, MATCHES_SHOWN + 1) : []
                const status = statusOf(p)
                return (
                  <tr key={p.payloadType} className="relative transition-colors hover:bg-slate-50">
                    <td className="px-4 py-2.5 align-top">
                      <Link href={detail(p)} prefetch={false} data-policy={p.payloadType} onClick={() => { opened = p.payloadType }} className="font-medium text-slate-900 after:absolute after:inset-0 hover:text-indigo-700">
                        <Highlight text={p.title} query={query} />
                      </Link>
                      <div className="font-mono text-xs leading-5 text-slate-600 [overflow-wrap:anywhere]"><Highlight text={p.identifier ?? p.payloadType} query={query} /></div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 md:hidden">
                        <span className="sm:hidden">{isDDM(p) ? 'DDM' : 'MDM'}</span>
                        <span>{p.supportedOS.join(', ')}</span>
                        <span className="sm:hidden">{p.settingCount} {p.settingCount === 1 ? 'setting' : 'settings'}</span>
                      </div>
                      {status && <div className="mt-1 lg:hidden"><Status status={status} /></div>}
                      {keys.length > 0 && (
                        <ul className="relative z-10 mt-1.5 space-y-0.5 border-l border-slate-300 pl-3">
                          {keys.slice(0, MATCHES_SHOWN).map(k => (
                            <li key={k.key} className="text-xs leading-5 text-slate-600">
                              <Link href={detail(p, k.key)} prefetch={false} className="font-mono text-slate-800 underline decoration-slate-300 underline-offset-2 [overflow-wrap:anywhere] hover:text-indigo-700 hover:decoration-indigo-700"><Highlight text={k.key} query={query} /></Link>
                              {k.title && k.title !== k.key && !k.key.endsWith(`.${k.title}`) && <span className="ml-2"><Highlight text={k.title} query={query} /></span>}
                            </li>
                          ))}
                          {keys.length > MATCHES_SHOWN && <li className="text-xs leading-5 text-slate-600">and more</li>}
                        </ul>
                      )}
                    </td>
                    <td className="hidden px-4 py-2.5 align-top text-slate-700 sm:table-cell">{isDDM(p) ? 'DDM' : 'MDM'}</td>
                    <td className="hidden px-4 py-2.5 align-top text-slate-700 md:table-cell">{p.supportedOS.join(', ')}</td>
                    <td className="hidden px-4 py-2.5 align-top lg:table-cell">{status && <Status status={status} />}</td>
                    <td className="hidden px-4 py-2.5 text-right sm:table-cell align-top tabular-nums text-slate-700">{p.settingCount}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">{children}</div>
}

function Toggle({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`inline-flex min-h-9 items-center gap-1.5 rounded-md border px-2.5 text-sm font-medium transition-colors sm:px-3 ${on ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400 hover:text-slate-900'}`}
    >
      {children}
    </button>
  )
}

function Status({ status }: { status: string }) {
  return (
    <span className={`inline-flex rounded border px-1.5 py-0.5 text-xs font-medium ${status === 'Removed' ? 'border-red-700 bg-red-700 text-white' : status === 'Deprecated' ? 'border-red-200 bg-red-50 text-red-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>
      {status}
    </span>
  )
}

function Empty({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-slate-300 bg-white px-6 py-12 text-center text-sm text-slate-600 shadow-sm">
      <h2 className="mb-1 text-base font-medium text-slate-900">{title}</h2>
      {children}
    </div>
  )
}
