import { availability, inheritSupport, type Availability, type SupportedOS } from './availability'
import type { PolicyDefinition, PolicyKey } from './policyTypes'

/** One setting, ready to show. */
export interface SettingRow {
  /** Path from the top of the policy, e.g. Rules.Rule.TeamIdentifier. Also its address on the page. */
  id: string
  /** The rows it's inside, outermost first. */
  parents: string[]
  key: string
  title: string
  type: string
  /** It describes each entry in the list it's inside, so its name isn't typed anywhere. */
  isItem?: boolean
  required: boolean
  default?: string
  content: string
  /** Allowed values, limits and formats, as label and value. */
  rules: Array<{ label: string; values: string[] }>
  platforms: Array<Pick<Availability, 'os' | 'introduced' | 'deprecated' | 'removed'>>
  /** Set if its platforms and needs are the same as the policy's, or as the setting it's inside, so they needn't be repeated. */
  sameAs?: 'policy' | 'parent'
  /** What it needs beyond the policy as a whole. */
  needs: string[]
  supervised: boolean
  newIn?: string
  /** Platforms where it's deprecated or removed, and the policy as a whole isn't. */
  deprecatedIn?: string
  removedIn?: string
}

const COMBINE: Record<string, string> = {
  'boolean-or': 'true if any is true',
  'boolean-and': 'true only if all are true',
  'number-min': 'the smallest value',
  'number-max': 'the largest value',
  'enum-first': 'the value listed first',
  'enum-last': 'the value listed last',
  first: 'the first value processed',
  'array-append': 'all lists joined together',
  'set-union': 'every value from any list',
  'set-intersection': 'only values in every list',
}

const show = (value: unknown): string => (typeof value === 'object' ? JSON.stringify(value) : value === '' ? '(empty)' : String(value))

/** Names platforms only when a rule doesn't apply to all of them. */
function where(all: Availability[], matching: Availability[]): string {
  return matching.length === all.length ? '' : ` on ${matching.map(a => a.os).join(', ')}`
}

function needs(own: Availability[], policy: Availability[]): string[] {
  const differs = (test: (a: Availability) => boolean) => own.filter(a => {
    const whole = policy.find(p => p.os === a.os)
    return test(a) && !(whole && test(whole))
  })
  const list: string[] = []
  const add = (test: (a: Availability) => boolean, text: string) => {
    const matching = differs(test)
    if (matching.length) list.push(text + where(own, matching))
  }
  add(a => a.supervised, 'Supervised')
  add(a => a.automatedEnrollment, 'Automated Device Enrolment')
  add(a => a.manualInstall === false, 'MDM only')
  add(a => a.userEnrollment === 'forbidden', 'Not with User Enrolment')
  add(a => a.userEnrollment === 'ignored', 'Ignored with User Enrolment')
  add(a => a.userEnrollment === 'required', 'User Enrolment only')
  add(a => a.sharedIPad === 'forbidden', 'Not on Shared iPad')
  add(a => a.sharedIPad === 'ignored', 'Ignored on Shared iPad')
  add(a => a.sharedIPad === 'required', 'Shared iPad only')
  return list
}

function rules(key: PolicyKey): SettingRow['rules'] {
  const list: SettingRow['rules'] = []
  const add = (label: string, ...values: unknown[]) => list.push({ label, values: values.map(show) })
  if (key.rangelist?.length) add('Allowed values', ...key.rangelist)
  if (key.range) {
    const { min, max } = key.range
    add('Range', min === undefined ? `up to ${max}` : max === undefined ? `${min} or more` : `${min} to ${max}`)
  }
  if (key.repetition) {
    const { min, max } = key.repetition
    add('Items', min === max ? `exactly ${min}` : max === undefined ? `${min} or more` : `${min ?? 0} to ${max}`)
  }
  const kind = key.valuetype || key.subtype?.replace(/[<>]/g, '')
  if (kind) add('Kind', kind)
  if (key.format) add('Format', key.format)
  if (key.assettypes?.length) add('Asset types', ...key.assettypes)
  if (key['asset-content-types']?.length) add('Content types', ...key['asset-content-types'])
  if (key.combinetype) list.push({ label: 'If set more than once', values: [COMBINE[key.combinetype] ?? key.combinetype] })
  return list
}

/** True for a structure that contains itself, such as a folder inside a folder. */
function repeats(key: PolicyKey, ancestors: PolicyKey[]): boolean {
  const names = (k: PolicyKey) => k.subkeys?.map(s => s.key).join()
  return !!key.subkeys?.length && ancestors.some(a => a.key === key.key && names(a) === names(key))
}

/** Every setting in a policy, in Apple's order, with nested settings straight after the one that holds them. */
export function settingRows(policy: PolicyDefinition): SettingRow[] {
  const whole = availability(policy.payload?.supportedOS)
  const rows: SettingRow[] = []
  const used = new Map<string, number>()

  const same = (a: SupportedOS, b: SupportedOS) => JSON.stringify(availability(a)) === JSON.stringify(availability(b))

  const visit = (key: PolicyKey, parent: SupportedOS, ancestors: PolicyKey[], parents: string[]) => {
    if (!key?.key) return
    const support = inheritSupport(parent, key.supportedOS)
    const own = availability(support)
    const path = parents.length ? `${parents.at(-1)}.${key.key}` : key.key
    const seen = used.get(path) ?? 0
    used.set(path, seen + 1)
    const id = seen ? `${path}~${seen + 1}` : path
    const again = repeats(key, ancestors)
    // Only what differs from the policy, which already says so for the whole page.
    const differs = (a: Availability, field: 'deprecated' | 'removed') => whole.find(p => p.os === a.os)?.[field] !== a[field]
    const deprecated = own.filter(a => a.deprecated && !a.removed && differs(a, 'deprecated'))
    const removed = own.filter(a => a.removed && differs(a, 'removed'))
    rows.push({
      id,
      parents,
      key: key.key,
      title: key.title && key.title !== key.key ? key.title : '',
      type: key.type?.replace(/[<>]/g, '') ?? '',
      isItem: ancestors.at(-1)?.type === '<array>' || undefined,
      required: key.presence === 'required',
      default: key.default === undefined || key.default === null ? undefined : show(key.default),
      content: [key.content, again && `This has the same settings as the \`${key.key}\` that contains it, so it can be nested.`].filter(Boolean).join('\n\n'),
      rules: rules(key),
      platforms: own.map(({ os, introduced, deprecated, removed }) => ({ os, introduced, deprecated, removed })),
      sameAs: parents.length && same(support, parent) ? 'parent' : same(support, policy.payload?.supportedOS) ? 'policy' : undefined,
      needs: needs(own, whole),
      supervised: own.some(a => a.supervised),
      newIn: key.isNew ? key.newOSInfo : undefined,
      deprecatedIn: deprecated.length ? deprecated.map(a => `${a.os} ${a.deprecated}`).join(', ') : undefined,
      removedIn: removed.length ? removed.map(a => `${a.os} ${a.removed}`).join(', ') : undefined,
    })
    if (!again) for (const child of key.subkeys ?? []) visit(child, support, [...ancestors, key], [...parents, id])
  }
  for (const key of Array.isArray(policy.payloadkeys) ? policy.payloadkeys : []) visit(key, policy.payload?.supportedOS, [], [])
  return rows
}
