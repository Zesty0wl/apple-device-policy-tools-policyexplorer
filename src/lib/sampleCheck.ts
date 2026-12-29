import type { PolicyKey } from './policyTypes'

/** Data and dates, kept apart from strings. */
class Other { constructor(readonly type: '<data>' | '<date>') {} }

/** Reads a plist well enough to check its keys and types. Null if it can't. */
function readPlist(xml: string): unknown {
  const tokens = [...xml.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<(\/?)([a-z]+)([^>]*?)(\/?)>([^<]*)/g)].map(m => ({ close: !!m[1], tag: m[2]!, empty: !!m[4], text: m[5]! }))
  let at = tokens.findIndex(t => t.tag === 'dict')
  const read = (): unknown => {
    const t = tokens[at++]
    if (!t || t.close) throw new Error('Unexpected end')
    if (t.tag === 'true' || t.tag === 'false') return t.tag === 'true'
    if (t.tag === 'dict' || t.tag === 'array') {
      const list: unknown[] = []
      const dict: Record<string, unknown> = {}
      while (!t.empty && tokens[at] && !tokens[at]!.close) {
        if (t.tag === 'array') { list.push(read()); continue }
        const name = String(read())
        dict[name] = read()
      }
      if (!t.empty) at++
      return t.tag === 'array' ? list : dict
    }
    if (!t.empty) at++ // its closing tag
    if (t.tag === 'integer' || t.tag === 'real') return Number(t.text)
    if (t.tag === 'data' || t.tag === 'date') return new Other(`<${t.tag}>`)
    return t.text
  }
  try { return at < 0 ? null : read() } catch { return null }
}

const isDict = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Other)

const typeOf = (v: unknown): string =>
  v instanceof Other ? v.type : Array.isArray(v) ? '<array>' : isDict(v) ? '<dictionary>' : typeof v === 'boolean' ? '<boolean>' : typeof v === 'number' ? '<integer>' : '<string>'

/** Keys any payload may have. */
const COMMON = /^Payload(Type|Version|Identifier|UUID|DisplayName|Description|Organization|Enabled|Scope|RemovalDisallowed)$/

interface Faults { unknown: string[]; wrong: string[]; missing: string[] }

/** Compares values with Apple's definitions of them. */
function compare(values: Record<string, unknown>, keys: PolicyKey[], faults: Faults, top = true) {
  if (keys.some(k => k.key === 'ANY')) return
  for (const k of keys) if (k.presence === 'required' && !(k.key in values)) faults.missing.push(k.key)
  for (const [name, value] of Object.entries(values)) {
    const key = keys.find(k => k.key === name)
    if (!key) { if (!(top && COMMON.test(name))) faults.unknown.push(name); continue }
    const type = typeOf(value)
    const expected = key.type.replace('real', 'integer')
    if (/^<(boolean|integer|string|array|dictionary|data|date)>$/.test(expected) && type !== expected) { faults.wrong.push(name); continue }
    if (key.rangelist?.length && !isDict(value) && !Array.isArray(value) && !key.rangelist.some(r => String(r) === String(value))) faults.wrong.push(name)
    if (isDict(value) && key.subkeys?.length) compare(value, key.subkeys, faults, false)
    if (Array.isArray(value) && key.subkeys?.length === 1 && key.subkeys[0]!.subkeys?.length) for (const v of value) if (isDict(v)) compare(v, key.subkeys[0]!.subkeys, faults, false)
  }
}

const listed = (names: string[]) => {
  const all = [...new Set(names)]
  const shown = all.length > 4 ? [...all.slice(0, 3), `${all.length - 3} more`] : all
  return shown.length > 1 ? `${shown.slice(0, -1).join(', ')} and ${shown.at(-1)}` : shown[0]!
}

/** What's wrong with one of Apple's example files, in words for the reader, or undefined if it's fine as it is. */
export function sampleProblem(text: string, identifier: string, keys: PolicyKey[] = []): string | undefined {
  if (!text.trimStart().startsWith('<')) {
    let file: { Type?: string; Payload?: unknown } | null = null
    try { file = JSON.parse(text) } catch { /* only part of one */ }
    if (!file?.Type) return 'This is part of a declaration, not a whole one.'
    if (file.Type !== identifier) return `This example is for ${file.Type}, not ${identifier}.`
    return isDict(file.Payload) ? describe(file.Payload, keys, identifier) : undefined
  }
  if (/<key>New item<\/key>/i.test(text)) return 'Apple’s file has a mistake: the whole profile is inside an extra “New item” key, so it won’t install. Use another sample, or remove that key and its <dict>.'
  const root = readPlist(text)
  if (!isDict(root)) return undefined
  const whole = Array.isArray(root.PayloadContent)
  const payloads = (whole ? root.PayloadContent as unknown[] : [root]).filter(isDict)
  const payload = payloads.find(p => p.PayloadType === identifier)
  if (!payload) {
    const other = payloads.map(p => p.PayloadType).find(t => typeof t === 'string')
    if (keys.length && !payloads.some(p => keys.some(k => k.key in p))) return `Don’t use this one. Apple’s file is for a different payload${other ? `, ${other},` : ''} and has none of this policy’s settings.`
    return `Apple’s file has a mistake: its PayloadType is ${other ?? 'missing'}, not ${identifier}. Correct it before you use it.`
  }
  return describe(payload, keys, identifier) ?? (whole ? undefined : 'This is only the payload. It goes in the PayloadContent list of a profile, with its own type, identifier and UUID.')
}

/** Payloads that take settings their own definition leaves out: any VPN setting, and printers with names of your own. */
const OPEN_ENDED = new Set(['com.apple.vpn.managed.applayer', 'com.apple.mcxprinting'])

function describe(values: Record<string, unknown>, keys: PolicyKey[], identifier: string): string | undefined {
  const faults: Faults = { unknown: [], wrong: [], missing: [] }
  if (keys.length) compare(values, keys, faults)
  if (OPEN_ENDED.has(identifier)) faults.unknown = []
  const parts = [
    faults.missing.length && `leaves out ${listed(faults.missing)}, which Apple marks as required`,
    faults.unknown.length && `has ${listed(faults.unknown)}, which Apple’s definition doesn’t include`,
    faults.wrong.length && `gives ${listed(faults.wrong)} a value that Apple’s definition doesn’t allow`,
  ].filter(Boolean) as string[]
  if (faults.unknown.length && !faults.missing.length && !faults.wrong.length) return `Apple’s file has ${listed(faults.unknown)}, which Apple’s definition doesn’t list, so devices may ignore ${new Set(faults.unknown).size > 1 ? 'them' : 'it'}.`
  if (parts.length) return `Don’t use this one as it is. Apple’s file ${parts.length > 1 ? `${parts.slice(0, -1).join(', ')}, and ${parts.at(-1)}` : parts[0]}.`
  if (values.EnableAssessment === false) return 'This turns Gatekeeper off, so the Mac runs apps from anyone. Don’t use it unless that’s what you want.'
  const old = keys.filter(k => k.key in values).flatMap(k => {
    const os = Object.entries(k.supportedOS ?? {})
    const gone = os.filter(([, s]) => s?.removed).map(([name, s]) => `${name} ${s.removed}`)
    const old = os.filter(([, s]) => s?.deprecated && !s.removed).map(([name, s]) => `${name} ${s.deprecated}`)
    const where = [gone.length && `removed in ${gone.join(', ')}`, old.length && `deprecated in ${old.join(', ')}`].filter(Boolean)
    return where.length ? [`${k.key} (${where.join('; ')})`] : []
  })
  return old.length ? `This uses ${listed(old)}. Check the settings below before you use it.` : undefined
}
