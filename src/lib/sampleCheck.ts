/** What's wrong with one of Apple's example files, in words for the reader, or undefined if it's fine as it is. */
export function sampleProblem(text: string, identifier: string): string | undefined {
  if (!text.trimStart().startsWith('<')) {
    try {
      const type = (JSON.parse(text) as { Type?: string })?.Type
      if (type === identifier) return undefined
      return type ? `This example is for ${type}, not ${identifier}.` : 'This is part of a declaration, not a whole one.'
    } catch {
      return 'This is part of a declaration, not a whole one.'
    }
  }
  const types = [...text.matchAll(/<key>PayloadType<\/key>\s*<string>([^<]*)<\/string>/g)].map(m => m[1]!)
  if (/<key>New item<\/key>/i.test(text)) return 'Apple’s file has a mistake: the whole profile is inside an extra “New item” key, so it won’t install. Use the starter instead, or remove that key and its <dict>.'
  if (!types.includes(identifier)) {
    const other = types.find(t => t !== 'Configuration')
    return `Apple’s file has a mistake: its PayloadType is ${other ?? 'missing'}, not ${identifier}. Correct it before you use it.`
  }
  if (!types.includes('Configuration')) return 'This is only the payload. It goes in the PayloadContent list of a profile, as in the starter.'
  return undefined
}
