import { filterPolicies, getMatchingKeys, type PolicyFilterOptions } from './policyFilter'
import type { GraphPolicy } from './policyGraph'
import type { PolicySummary } from './policyTypes'
import { displayTitle } from './utils'

// The policy list is sent without the text of its 3,000 or so settings, which would make the page over ten times bigger.
// The browser fetches that from /api/search-index the first time it's needed.

export type SearchIndex = Array<[payloadType: string, keys: Array<[key: string, title: string, content: string]>]>

/** A search the server has already done, for addresses that include one. */
export interface InitialMatches {
  term: string
  ids: string[]
  keys: Record<string, Array<{ key: string; title: string }>>
}

export const MATCHES_SHOWN = 3

/** Just what the list shows and filters by. Keys are kept only if they're new, for the "New" filter. */
export function listItem(p: PolicySummary): PolicySummary {
  return {
    title: displayTitle(p.title),
    payloadType: p.payloadType,
    identifier: p.identifier,
    description: '',
    supportedOS: p.supportedOS,
    keyCount: p.keyCount,
    settingCount: p.settingCount ?? p.keys.length,
    category: p.category,
    isNew: p.isNew || undefined,
    newOSInfo: p.newOSInfo || undefined,
    isDeprecated: p.isDeprecated || undefined,
    payloadDeprecated: p.payloadDeprecated,
    keys: p.keys.filter(k => k.isNew).map(k => ({ key: k.key, title: '', content: '', isNew: true, newOSInfo: k.newOSInfo })),
  }
}

export const searchIndex = (policies: PolicySummary[]): SearchIndex =>
  policies.map(p => [p.payloadType, [['', '', p.description], ...p.keys.map(k => [k.key, k.title === k.key ? '' : k.title, k.content] as [string, string, string])]])

/** What the graph shows, without the text of settings. */
export const graphPolicy = (p: GraphPolicy): GraphPolicy =>
  ({ ...listItem(p), description: p.description, payloadIntroduced: p.payloadIntroduced, group: p.group, connections: p.connections })

/** Puts the setting text back into the list. */
export function withIndex<P extends PolicySummary>(list: P[], index: SearchIndex): P[] {
  const byType = new Map(index)
  return list.map(p => {
    const [head, ...keys] = byType.get(p.payloadType) ?? []
    if (!head) return p
    const fresh = new Map(p.keys.map(k => [k.key, k]))
    return { ...p, description: head[2], keys: keys.map(([key, title, content]) => ({ ...fresh.get(key), key, title: title || key, content })) }
  })
}

export function initialMatches(policies: PolicySummary[], term: string): InitialMatches {
  const found = filterPolicies(policies, { searchTerm: term })
  return {
    term,
    ids: found.map(p => p.payloadType),
    keys: Object.fromEntries(found.map(p => [p.payloadType, getMatchingKeys(p, term, MATCHES_SHOWN + 1).map(k => ({ key: k.key, title: k.title }))]).filter(([, k]) => k!.length)),
  }
}

export interface ListFilters { search: string; os: string; category: string; status: 'all' | 'new' | 'deprecated' }

/** Reads filters from an address, ignoring anything that isn't one of the choices. */
export function readFilters(get: (name: string) => string | null | undefined): ListFilters {
  const oneOf = <T extends string>(value: string | null | undefined, choices: readonly T[], otherwise: T): T =>
    choices.find(c => c === value) ?? otherwise
  return {
    search: get('search') ?? '',
    os: oneOf(get('os'), ['iOS', 'macOS', 'tvOS', 'visionOS', 'watchOS', ''] as const, ''),
    category: oneOf(get('category'), ['Configuration Profile', 'Declarative', ''] as const, ''),
    status: oneOf(get('status'), ['all', 'new', 'deprecated'] as const, 'all'),
  }
}

export function filterQuery({ search, os, category, status }: ListFilters, branch: string): URLSearchParams {
  const params = new URLSearchParams()
  if (branch !== 'release') params.set('branch', branch)
  if (search.trim()) params.set('search', search.trim())
  if (os) params.set('os', os)
  if (category) params.set('category', category)
  if (status !== 'all') params.set('status', status)
  return params
}

export const filterOptions = (f: ListFilters): PolicyFilterOptions =>
  ({ searchTerm: f.search, selectedOS: f.os || null, selectedCategory: f.category || null, statusFilter: f.status })
