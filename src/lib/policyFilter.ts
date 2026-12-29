import { COMMON_NAMES } from './commonNames'
import { equivalents } from './equivalents'
import type { PolicySummary } from './policyTypes'

// Search and filtering shared by the policy list and /api/search, so both give the same answers.

export interface PolicyFilterOptions {
  searchTerm?: string
  selectedOS?: string | null
  /** 'Configuration Profile' for an exact match, or 'Declarative' for any kind of declaration. */
  selectedCategory?: string | null
  statusFilter?: 'all' | 'new' | 'deprecated'
}

type Key = PolicySummary['keys'][number]

/** Lower case, with hyphens inside words dropped, so "wifi" and "Wi-Fi" are the same. */
export const normalise = (text: string): string => text.toLowerCase().replace(/(?<=[\p{L}\p{N}])[-\u2010\u2011](?=[\p{L}\p{N}])/gu, '')

export const searchWords = (term: string): string[] => [...new Set(normalise(term).split(/[\s,;"“”]+/).filter(Boolean))]

/** Text to search, with a second copy in which each word of a name like allowAirDrop stands alone. */
const searchable = (text: string): string => {
  const split = text.replace(/([a-z\d])([A-Z])/g, '$1 $2').replace(/([A-Z])([A-Z][a-z])/g, '$1 $2')
  return split === text ? normalise(text) : `${normalise(text)}\n${normalise(split)}`
}

const starts = new Map<string, RegExp>()
/** Whether text has a word in it. Three letters or fewer must start a word, or "sso" would find "accessory". */
function has(text: string, word: string): boolean {
  if (word.length > 3 || !/^[a-z0-9]+$/.test(word)) return text.includes(word)
  let start = starts.get(word)
  if (!start) {
    if (starts.size > 500) starts.clear()
    starts.set(word, start = new RegExp(`(?<![a-z0-9])${word}`))
  }
  return start.test(text)
}

interface IndexedKey { key: Key; name: string; path: string; title: string; nameText: string; label: string; own: string; all: string }
interface IndexedPolicy { title: string; titleText: string; types: string[]; head: string; description: string; keys: IndexedKey[] }

const indexed = new WeakMap<PolicySummary, IndexedPolicy>()

function indexPolicy(policy: PolicySummary): IndexedPolicy {
  let entry = indexed.get(policy)
  if (entry) return entry
  const title = normalise(policy.title || '')
  const types = [policy.payloadType, policy.identifier].filter((t): t is string => !!t).map(normalise)
  const titleText = searchable(policy.title || '')
  entry = {
    title,
    titleText,
    types,
    head: [titleText, ...[policy.payloadType, policy.identifier].map(t => searchable(t ?? ''))].join('\n'),
    description: normalise(policy.description || ''),
    keys: (policy.keys || []).map(key => {
      const path = normalise(key.key || '')
      const keyTitle = normalise(key.title || '')
      const raw = key.key || ''
      const nameText = searchable(raw.slice(raw.lastIndexOf('.') + 1))
      const label = `${searchable(raw)}\n${searchable(key.title || '')}`
      return { key, path, name: path.slice(path.lastIndexOf('.') + 1), title: keyTitle, nameText, label, own: `${nameText}\n${keyTitle}`, all: `${label}\n${normalise(key.content || '')}` }
    }),
  }
  indexed.set(policy, entry)
  return entry
}

// Words that say what to do with a feature and not which one: "block AirDrop", "how to turn off Siri".
const FILLER = new Set('how to do i a an the of on in for with my turn off block prevent stop disable enable allow force require set configure policy setting settings mac macs hide show digit digits day days iphone ipad device devices user users'.split(' '))
const withoutFiller = (term: string) => searchWords(term).filter(w => !FILLER.has(w) && !/^\d+$/.test(w)).join(' ')
/** Without the s that makes a word plural. */
const singular = (text: string) => text.replace(/(?<=[^\Ws]{3})s\b/g, '')

/** The settings, or whole policies (with no key), that a common name stands for. A long enough start of one counts too. */
function commonTargets(phrase: string): Array<[payloadType: string, key?: string]> {
  const plain = singular(withoutFiller(phrase))
  if (plain.length < 2) return []
  return COMMON_NAMES.filter(([names]) => names.some(n => { 
    const name = singular(normalise(n))
    return name === phrase || name === plain || singular(withoutFiller(name)) === plain || (plain.length > 4 && (name.startsWith(phrase) || name.startsWith(plain)))
  })).flatMap(([, targets]) => targets)
}

/** Settings in one policy that a common name stands for: "full disk access" is SystemPolicyAllFiles. */
export const commonKeys = (payloadType: string, term: string): string[] =>
  commonTargets(normalise(term.trim())).flatMap(([type, key]) => (type === payloadType && key ? [key] : []))

const hasAll = (text: string, words: string[]) => words.every(w => has(text, w))

/** The score of a key that matches only through the names of the keys it's inside. */
const ONLY_INSIDE = 90

/** How well a key matches, or 0. Words may be shared between the key and the name of its policy ("wifi password"). */
function scoreKey(entry: IndexedPolicy, key: IndexedKey, words: string[], phrase: string): number {
  if (key.name === phrase || key.path === phrase || key.title === phrase) return 800
  if (hasAll(key.nameText, words)) return 500
  if (hasAll(key.label, words)) return words.some(w => has(key.own, w)) ? 420 : ONLY_INSIDE
  const own = words.filter(w => has(key.all, w))
  if (own.length === words.length) return 120
  if (!own.length || !words.every(w => own.includes(w) || has(entry.head, w))) return 0
  // The rest of the words name the policy.
  return own.every(w => has(key.label, w)) ? 450 : 100
}

/** True if Apple has removed it from every platform it worked on. */
export const isRemoved = (p: PolicySummary): boolean => !!p.payloadRemoved && p.supportedOS.every(os => p.payloadRemoved![os])

/** How well a policy matches a search, or 0 if it doesn't. */
export function scorePolicy(policy: PolicySummary, term: string): number {
  const words = searchWords(term)
  if (!words.length) return 1
  const phrase = normalise(term.trim())
  const entry = indexPolicy(policy)

  let score = 0
  if (entry.types.includes(phrase)) score = 1000
  else if (entry.title === phrase) score = 950
  else {
    const place = commonTargets(phrase).findIndex(([type]) => type === policy.payloadType)
    if (place >= 0) score = 940 - place // in the order listed
    else if (entry.title.startsWith(phrase)) score = 700
    else if (hasAll(entry.titleText, words)) score = 600
    else if (hasAll(entry.head, words)) score = 550
    else if (hasAll(`${entry.head}\n${entry.description}`, words)) score = 200
  }
  if (score < 800) for (const key of entry.keys) score = Math.max(score, scoreKey(entry, key, words, phrase))
  // Something that no longer works anywhere comes after what does, unless it was asked for by its identifier.
  return score > 0 && score < 1000 && isRemoved(policy) ? score / 2 : score
}

/** The policies that match every filter. With a search term, the best match comes first. */
export function filterPolicies<P extends PolicySummary>(
  policies: P[],
  { searchTerm = '', selectedOS = null, selectedCategory = null, statusFilter = 'all' }: PolicyFilterOptions,
): P[] {
  const filtered = policies.filter(policy => {
    if (selectedOS && !policy.supportedOS.includes(selectedOS)) return false
    if (selectedCategory && (selectedCategory === 'Declarative' ? !policy.category.includes('Declarative') : policy.category !== selectedCategory)) return false
    if (statusFilter === 'deprecated') {
      return selectedOS ? !!policy.payloadDeprecated?.[selectedOS] : !!policy.isDeprecated
    }
    if (statusFilter === 'new') {
      const isNew = (item: { isNew?: boolean; newOSInfo?: string }) => !!item.isNew && (!selectedOS || !!item.newOSInfo?.includes(selectedOS))
      return isNew(policy) || !!policy.keys?.some(isNew)
    }
    return true
  })
  if (!searchTerm.trim()) return filtered
  const ranked = filtered
    .map(policy => ({ policy, score: scorePolicy(policy, searchTerm) }))
    .filter(m => m.score > 0)
    .sort((a, b) => b.score - a.score || a.policy.title.localeCompare(b.policy.title))
  // What to use now comes before the deprecated policy it replaces, unless that was asked for by its identifier.
  for (const old of ranked.filter(m => m.policy.isDeprecated && m.score < 1000)) {
    const newer = equivalents(old.policy.payloadType)
    const moved = ranked.filter((m, i) => newer.includes(m.policy.payloadType) && i > ranked.indexOf(old))
    for (const m of moved) {
      ranked.splice(ranked.indexOf(m), 1)
      ranked.splice(ranked.indexOf(old), 0, m)
    }
  }
  return ranked.map(m => m.policy)
}

/** The keys in a policy that match a search, best first. They show why a policy was found. */
export function getMatchingKeys(policy: PolicySummary, searchTerm: string, limit = 3): PolicySummary['keys'] {
  const words = searchWords(searchTerm)
  if (!words.length) return []
  const phrase = normalise(searchTerm.trim())
  const entry = indexPolicy(policy)
  const common = commonKeys(policy.payloadType, searchTerm)
  const matches = entry.keys.map(k => ({ key: k.key, score: common.includes(k.key.key) ? 900 : scoreKey(entry, k, words, phrase) })).filter(m => m.score > 0)
  // If ScreenCapture matches, everything inside it would too.
  const better = matches.filter(m => m.score !== ONLY_INSIDE)
  return (better.length ? better : matches)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(m => m.key)
}

/** Edits needed to turn one word into another, counting two swapped letters as one. Gives up past `limit`. */
function distance(a: string, b: string, limit: number): number {
  if (Math.abs(a.length - b.length) > limit) return limit + 1
  let before: number[] = []
  let last = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      row[j] = Math.min(last[j]! + 1, row[j - 1]! + 1, last[j - 1]! + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j]!, before[j - 2]! + 1)
    }
    if (Math.min(...row) > limit) return limit + 1
    before = last
    last = row
  }
  return last[b.length]!
}

const vocabularies = new WeakMap<PolicySummary[], Map<string, number>>()

/** Every word in the names of policies and settings, and how often it's used. */
function vocabulary(policies: PolicySummary[]): Map<string, number> {
  let words = vocabularies.get(policies)
  if (words) return words
  words = new Map()
  const add = (text: string) => {
    for (const w of text.replace(/([a-z])([A-Z])/g, '$1 $2').split(/[^\p{L}\p{N}-]+/u).concat(text.split(/[^\p{L}\p{N}-]+/u))) {
      const word = normalise(w)
      if (word.length > 3) words!.set(word, (words!.get(word) ?? 0) + 1)
    }
  }
  for (const p of policies) {
    add(p.title)
    for (const k of p.keys) add(`${k.key.slice(k.key.lastIndexOf('.') + 1)} ${k.title}`)
  }
  for (const [names] of COMMON_NAMES) names.forEach(add)
  vocabularies.set(policies, words)
  return words
}

/**
 * The search to use: the one given if it finds anything, then without words like "block", then with typing mistakes
 * corrected. Returns the original if nothing helps.
 */
export function resolveSearch(policies: PolicySummary[], term: string): string {
  const finds = (t: string) => !!t && policies.some(p => scorePolicy(p, t) > 0)
  if (!term.trim() || finds(term)) return term
  const plain = withoutFiller(term)
  if (finds(plain)) return plain
  const known = vocabulary(policies)
  const correct = (word: string) => {
    if (word.length < 4 || known.has(word)) return word
    const limit = word.length > 7 ? 2 : 1
    let best = word
    let bestScore = Infinity
    for (const [candidate, uses] of known) {
      if (word === `${candidate}s`) continue // a plural isn't a mistake: "teams" isn't "team"
      const d = distance(word, candidate, limit)
      const score = d - Math.min(uses, 99) / 100
      if (d <= limit && score < bestScore) { best = candidate; bestScore = score }
    }
    return best
  }
  const corrected = searchWords(plain || term).map(correct).join(' ')
  return finds(corrected) ? corrected : term
}
