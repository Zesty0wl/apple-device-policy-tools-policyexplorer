import type { PolicyKey } from './policyTypes'

/** What's wrong with one of Apple's example files, in words for the reader, or undefined if it's fine as it is. */
export function sampleProblem(text: string, identifier: string, keys: PolicyKey[] = []): string | undefined {
  if (!text.trimStart().startsWith('<')) {
    try {
      const type = (JSON.parse(text) as { Type?: string })?.Type
      if (type === identifier) return undefined
      return type ? `This example is for ${type}, not ${identifier}.` : 'This is part of a declaration, not a whole one.'
    } catch {
      return 'This is part of a declaration, not a whole one.'
    }
  }
  const names = new Set([...text.matchAll(/<key>([^<]*)<\/key>/g)].map(m => m[1]!))
  const types = [...text.matchAll(/<key>PayloadType<\/key>\s*<string>([^<]*)<\/string>/g)].map(m => m[1]!)
  if (/<key>New item<\/key>/i.test(text)) return 'Apple’s file has a mistake: the whole profile is inside an extra “New item” key, so it won’t install. Use another sample, or remove that key and its <dict>.'
  if (!types.includes(identifier)) {
    const other = types.find(t => t !== 'Configuration')
    if (keys.length && !keys.some(k => names.has(k.key))) return `Don’t use this one. Apple’s file is for a different payload${other ? `, ${other},` : ''} and has none of this policy’s settings.`
    return `Apple’s file has a mistake: its PayloadType is ${other ?? 'missing'}, not ${identifier}. Correct it before you use it.`
  }
  const missing = keys.filter(k => k.presence === 'required' && !names.has(k.key)).map(k => k.key)
  if (missing.length) return `Apple’s file leaves out ${missing.join(' and ')}, which Apple marks as required.`
  if (!types.includes('Configuration')) return 'This is only the payload. It goes in the PayloadContent list of a profile, with its own type, identifier and UUID.'
  if (/<key>EnableAssessment<\/key>\s*<false\/>/.test(text)) return 'This turns Gatekeeper off, so the Mac runs apps from anyone. Don’t use it unless that’s what you want.'
  const old = keys.filter(k => names.has(k.key) && Object.values(k.supportedOS ?? {}).some(os => os?.deprecated || os?.removed)).map(k => k.key)
  if (old.length) return `This uses ${old.join(' and ')}, which Apple has deprecated on at least one platform. Check the settings below before you use it.`
  return undefined
}
