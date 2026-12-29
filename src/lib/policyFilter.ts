import type { PolicySummary } from './policyTypes'

// Search and filtering shared by the policy list, the graph and /api/search, so all three give the same answers.

export interface PolicyFilterOptions {
  searchTerm?: string
  selectedOS?: string | null
  /** 'Configuration Profile' for an exact match, or 'Declarative' for any kind of declaration. */
  selectedCategory?: string | null
  statusFilter?: 'all' | 'new' | 'deprecated'
}

type Key = PolicySummary['keys'][number]

// What admins call things, where Apple's definitions use another name.
const COMMON_NAMES: Array<[phrases: string[], payloadTypes: string[]]> = [
  [['pppc', 'tcc', 'full disk access', 'screen recording permission', 'accessibility permission'], ['com.apple.TCC.configuration-profile-policy']],
  [['kext', 'kernel extension'], ['com.apple.syspolicy.kernel-extension-policy']],
  [['system extension', 'sysext'], ['com.apple.system-extension-policy']],
  [['gatekeeper'], ['com.apple.systempolicy.control', 'com.apple.systempolicy.managed']],
  [['login items', 'background items'], ['com.apple.servicemanagement']],
  [['platform sso', 'psso', 'single sign-on'], ['com.apple.extensiblesso']],
  [['kiosk', 'single app mode'], ['com.apple.app.lock']],
  [['disk encryption', 'filevault'], ['com.apple.MCX.FileVault2', 'com.apple.security.FDERecoveryKeyEscrow']],
  [['password policy', 'pin code'], ['passcode.settings', 'com.apple.mobiledevice.passwordpolicy']],
  [['os update', 'software update', 'forced update'], ['softwareupdate.enforcement.specific', 'softwareupdate.settings', 'com.apple.SoftwareUpdate']],
]

/** Lower case, with hyphens inside words dropped, so "wifi" and "Wi-Fi" are the same. */
export const normalise = (text: string): string => text.toLowerCase().replace(/(?<=[\p{L}\p{N}])[-\u2010\u2011](?=[\p{L}\p{N}])/gu, '')

export const searchWords = (term: string): string[] => [...new Set(normalise(term).split(/[\s,;"“”]+/).filter(Boolean))]

interface IndexedKey { key: Key; name: string; path: string; title: string; all: string }
interface IndexedPolicy { title: string; types: string[]; head: string; description: string; keys: IndexedKey[] }

const indexed = new WeakMap<PolicySummary, IndexedPolicy>()

function indexPolicy(policy: PolicySummary): IndexedPolicy {
  let entry = indexed.get(policy)
  if (entry) return entry
  const title = normalise(policy.title || '')
  const types = [policy.payloadType, policy.identifier].filter((t): t is string => !!t).map(normalise)
  entry = {
    title,
    types,
    head: [title, ...types].join('\n'),
    description: normalise(policy.description || ''),
    keys: (policy.keys || []).map(key => {
      const path = normalise(key.key || '')
      const keyTitle = normalise(key.title || '')
      return { key, path, name: path.slice(path.lastIndexOf('.') + 1), title: keyTitle, all: `${path}\n${keyTitle}\n${normalise(key.content || '')}` }
    }),
  }
  indexed.set(policy, entry)
  return entry
}

const hasAll = (text: string, words: string[]) => words.every(w => text.includes(w))

/** The score of a key that matches only through the names of the keys it's inside. */
const ONLY_INSIDE = 90

/** How well a key matches, or 0. Words may be shared between the key and the name of its policy ("wifi password"). */
function scoreKey(entry: IndexedPolicy, key: IndexedKey, words: string[], phrase: string): number {
  if (key.name === phrase || key.path === phrase || key.title === phrase) return 800
  if (hasAll(key.name, words)) return 500
  if (hasAll(`${key.path}\n${key.title}`, words)) return words.some(w => `${key.name}\n${key.title}`.includes(w)) ? 420 : ONLY_INSIDE
  const own = words.filter(w => key.all.includes(w))
  if (own.length === words.length) return 120
  if (!own.length || !words.every(w => own.includes(w) || entry.head.includes(w))) return 0
  // The rest of the words name the policy.
  return own.every(w => `${key.path}\n${key.title}`.includes(w)) ? 450 : 100
}

/** How well a policy matches a search, or 0 if it doesn't. */
export function scorePolicy(policy: PolicySummary, term: string): number {
  const words = searchWords(term)
  if (!words.length) return 1
  const phrase = normalise(term.trim())
  const entry = indexPolicy(policy)

  let score = 0
  if (entry.types.includes(phrase)) score = 1000
  else if (entry.title === phrase) score = 950
  else if (phrase.length > 2 && COMMON_NAMES.some(([names, types]) => types.includes(policy.payloadType) && names.some(n => normalise(n).startsWith(phrase)))) score = 900
  else if (entry.title.startsWith(phrase)) score = 700
  else if (hasAll(entry.title, words)) score = 600
  else if (hasAll(entry.head, words)) score = 550
  else if (hasAll(`${entry.head}\n${entry.description}`, words)) score = 200
  if (score >= 800) return score
  for (const key of entry.keys) score = Math.max(score, scoreKey(entry, key, words, phrase))
  return score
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
  return filtered
    .map(policy => ({ policy, score: scorePolicy(policy, searchTerm) }))
    .filter(m => m.score > 0)
    .sort((a, b) => b.score - a.score || a.policy.title.localeCompare(b.policy.title))
    .map(m => m.policy)
}

/** The keys in a policy that match a search, best first. They show why a policy was found. */
export function getMatchingKeys(policy: PolicySummary, searchTerm: string, limit = 3): PolicySummary['keys'] {
  const words = searchWords(searchTerm)
  if (!words.length) return []
  const phrase = normalise(searchTerm.trim())
  const entry = indexPolicy(policy)
  const matches = entry.keys.map(k => ({ key: k.key, score: scoreKey(entry, k, words, phrase) })).filter(m => m.score > 0)
  // If ScreenCapture matches, everything inside it would too.
  const better = matches.filter(m => m.score !== ONLY_INSIDE)
  return (better.length ? better : matches)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(m => m.key)
}
