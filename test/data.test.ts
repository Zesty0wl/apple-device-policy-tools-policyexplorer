import { describe, expect, it } from 'vitest'
import { enrichPolicy } from '../src/data/detail'
import { parseRefs } from '../src/data/github'
import { parseBranch, type SourceFile } from '../src/data/parse'
import { refresh, type Source } from '../src/data/refresh'
import { MANIFEST_KEY, type BranchIndex, type Manifest } from '../src/data/store'
import { parsePax, readTar } from '../src/data/tar'
import { compareVersions } from '../src/lib/versions'

// ---- Helpers ----

const bytes = (s: string) => new TextEncoder().encode(s)

function header(name: string, size: number, type: string, prefix = ''): Uint8Array {
  const block = new Uint8Array(512)
  const set = (text: string, at: number) => block.set(bytes(text), at)
  set(name, 0)
  set(size.toString(8).padStart(11, '0'), 124)
  set((1_700_000_000).toString(8).padStart(11, '0'), 136)
  set('        ', 148)
  set(type, 156)
  set('ustar', 257)
  set(prefix, 345)
  set(block.reduce((a, b) => a + b, 0).toString(8).padStart(6, '0') + '\0 ', 148)
  return block
}
const padded = (data: Uint8Array) => {
  const out = new Uint8Array(Math.ceil(data.length / 512) * 512)
  out.set(data)
  return out
}
const join = (...parts: Uint8Array[]) => new Uint8Array(Buffer.concat(parts))
const file = (name: string, text: string, prefix = '') => join(header(name, bytes(text).length, '0', prefix), padded(bytes(text)))
const END = new Uint8Array(1024)

/** Streams data in awkwardly sized pieces. */
const stream = (data: Uint8Array, step = 77) => new ReadableStream<Uint8Array>({
  start(c) {
    for (let i = 0; i < data.length; i += step) c.enqueue(data.slice(i, i + step))
    c.close()
  },
})
async function readAll(data: Uint8Array): Promise<Record<string, string>> {
  const out: Record<string, string> = {}
  for await (const entry of readTar(stream(data))) out[entry.path] = await entry.text()
  return out
}

// ---- Tests ----

describe('reading a tar archive', () => {
  it('reads files, long paths and empty files', async () => {
    const long = `top/${'deep/'.repeat(30)}file.yaml`
    const record = (text: string) => {
      let length = text.length + 3
      while (`${length} ${text}\n`.length !== length) length = `${length} ${text}\n`.length
      return bytes(`${length} ${text}\n`)
    }
    const pax = record(`path=${long}`)
    const archive = join(
      header('pax_global_header', 0, 'g'),
      header('top/', 0, '5'),
      file('a.yaml', 'title: Café', 'top'),
      file('top/empty.yaml', ''),
      header('x', pax.length, 'x'), padded(pax),
      file('cut-off-name', 'long'),
      END,
    )
    expect(await readAll(archive)).toEqual({ 'top/a.yaml': 'title: Café', 'top/empty.yaml': '', [long]: 'long' })
    expect(parsePax(pax)).toEqual({ path: long })
  })
  it('discards the contents of files nobody reads', async () => {
    const seen: string[] = []
    for await (const entry of readTar(stream(join(file('a', 'x'.repeat(2000)), file('b', 'y'), END)))) {
      seen.push(entry.path)
      if (entry.path === 'b') expect(await entry.text()).toBe('y')
    }
    expect(seen).toEqual(['a', 'b'])
  })
  it('rejects damaged and cut-off archives', async () => {
    const good = join(file('a', 'hello'), END)
    await expect(readAll(good.slice(0, 600))).rejects.toThrow(/ended early/)
    await expect(readAll(good.slice(0, 1024))).rejects.toThrow(/ended early/)
    const bad = good.slice()
    bad[0] = 0x7a
    await expect(readAll(bad)).rejects.toThrow(/damaged/)
  })
})

describe("reading GitHub's list of branches", () => {
  const line = (s: string) => (s.length + 4).toString(16).padStart(4, '0') + s
  const sha = (c: string) => c.repeat(40)
  const body = `${line('# service=git-upload-pack\n')}0000${line(`${sha('a')} HEAD\0multi_ack symref=HEAD:refs/heads/release\n`)}${line(`${sha('b')} refs/heads/a-seed\n`)}${line(`${sha('a')} refs/heads/release\n`)}${line(`${sha('c')} refs/pull/1/head\n`)}${line(`${sha('d')} refs/tags/v1\n`)}0000`
  it('keeps only branches, release first', () => {
    expect(parseRefs(body)).toEqual([{ name: 'release', sha: sha('a') }, { name: 'a-seed', sha: sha('b') }])
  })
  it('rejects a cut-off or unexpected answer', () => {
    expect(() => parseRefs(body.slice(0, -4))).toThrow(/cut short/)
    expect(() => parseRefs('<!DOCTYPE html>')).toThrow(/couldn't be read/)
  })
})

const dock = `title: Dock
description: The Dock
payload:
  payloadtype: com.apple.dock
  supportedOS:
    iOS: { introduced: n/a }
    macOS: { introduced: '10.7' }
payloadkeys:
- key: size
  type: <integer>
  content: Icon size
- key: apps
  type: <array>
  supportedOS:
    macOS: { introduced: '27.0' }
  subkeys:
  - key: name
    type: <string>
    supportedOS:
      macOS: { introduced: '10.9', deprecated: '15.0' }
`
const wifi = `title: A network
payload:
  payloadtype: com.apple.MCX
  supportedOS:
    macOS: { introduced: '27.0', deprecated: '27.0' }
`
const passcode = `title: Passcode
payload:
  declarationtype: com.apple.configuration.passcode.settings
  supportedOS:
    iOS: { introduced: '15.0' }
    tvOS: { introduced: n/a }
    watchOS: { introduced: '10.0' }
payloadkeys: []
examples:
- title: Configuration example
  files:
  - file: examples/passcode.json
`
const FILES: SourceFile[] = [
  { path: 'declarative/declarations/configurations/passcode.settings.yaml', text: passcode },
  { path: 'mdm/profiles/com.apple.dock.yaml', text: dock },
  { path: 'mdm/profiles/com.apple.MCX(WiFi).yaml', text: wifi },
  { path: 'mdm/profiles/broken.yaml', text: 'a: [' },
  { path: 'examples/passcode.json', text: '{"Type":"x"}' },
]

describe("parsing Apple's definitions", () => {
  const parsed = parseBranch(FILES, 'release', 'abc')
  it('builds summaries sorted by title', () => {
    expect(parsed.policies.map(p => p.payloadType)).toEqual(['com.apple.MCX(WiFi)', 'com.apple.dock', 'passcode.settings'])
    expect(parsed.policies[1]).toMatchObject({
      supportedOS: ['macOS'], keyCount: 2, isNew: false, isDeprecated: false, category: 'Configuration Profile', lastModified: 'abc',
      fileUrl: 'https://github.com/apple/device-management/blob/release/mdm/profiles/com.apple.dock.yaml',
    })
    expect(parsed.skipped).toEqual(['mdm/profiles/broken.yaml'])
  })
  it("reads a declaration's platforms and real identifier", () => {
    expect(parsed.policies[2]).toMatchObject({ supportedOS: ['iOS', 'watchOS'], identifier: 'com.apple.configuration.passcode.settings' })
    expect(parsed.policies[0]).toMatchObject({ payloadType: 'com.apple.MCX(WiFi)', identifier: 'com.apple.MCX' })
  })
  it('marks what is new in the latest version, including in subkeys', () => {
    expect(parsed.latestVersions).toEqual({ macOS: '27.0', iOS: '15.0', watchOS: '10.0' })
    expect(parsed.allVersions).toEqual({ macOS: ['27.0', '10.9', '10.7'], iOS: ['15.0'], watchOS: ['10.0'] })
    expect(parsed.policies[0]).toMatchObject({ isNew: true, newOSInfo: 'macOS 27.0', isDeprecated: true, deprecatedOSInfo: 'macOS 27.0' })
    expect(parsed.policies[1]!.keys.map(k => [k.key, k.isNew, k.deprecated])).toEqual([
      ['size', false, undefined], ['apps', true, undefined], ['apps.name', false, { macOS: '15.0' }],
    ])
  })
  it('enriches the full record without changing the original', () => {
    const source = parsed.documents.find(d => d.fileName === 'com.apple.dock.yaml')!.document
    const before = JSON.stringify(source)
    const detail = enrichPolicy(source, parsed.latestVersions)!
    expect(detail.payloadkeys[1]).toMatchObject({ isNew: true, newOSInfo: 'macOS 27.0', supportedOS: { macOS: { introduced: '27.0', isDeprecated: false } } })
    expect(detail.payloadkeys[1]!.subkeys![0]!.supportedOS!.macOS.isDeprecated).toBe(true)
    expect(JSON.stringify(source)).toBe(before)
    expect(enrichPolicy({ title: 'x' } as never, {})).toBeNull()
  })
  it('compares versions by number', () => {
    expect([compareVersions('10.10', '10.9'), compareVersions('26', '26.0'), compareVersions('n/a', '1')]).toEqual([1, 0, -1])
  })
})

describe('refreshing the stored data', () => {
  class FakeBucket {
    objects = new Map<string, { text: string; uploaded: Date }>()
    async get(key: string) {
      const o = this.objects.get(key)
      return o ? { json: async () => JSON.parse(o.text), text: async () => o.text } : null
    }
    async put(key: string, text: string) { this.objects.set(key, { text, uploaded: new Date() }) }
    async delete(keys: string[]) { for (const k of keys) this.objects.delete(k) }
    async list({ prefix }: { prefix: string }) {
      return { truncated: false, objects: [...this.objects].filter(([k]) => k.startsWith(prefix)).map(([key, o]) => ({ key, uploaded: o.uploaded })) }
    }
    async manifest() { return (await this.get(MANIFEST_KEY))!.json() as Promise<Manifest> }
    age() { for (const o of this.objects.values()) o.uploaded = new Date(0) }
    versions() { return new Set([...this.objects.keys()].filter(k => k !== MANIFEST_KEY).map(k => k.split('/')[1])) }
  }
  const source = (branches: Record<string, string>, files = FILES): Source => ({
    listBranches: async () => Object.entries(branches).map(([name, sha]) => ({ name, sha })),
    downloadCommit: async () => ({ files, commitDate: '2026-01-01T00:00:00.000Z' }),
  })
  const run = (b: FakeBucket, s: Source) => refresh(b as unknown as R2Bucket, { source: s })

  it('stores every branch, then only what changed, then clears old versions', async () => {
    const b = new FakeBucket()
    expect(await run(b, source({ release: '1', seed: '2' }))).toMatchObject({ updated: [{ branch: 'release', policies: 3 }, { branch: 'seed' }] })
    const first = await b.manifest()
    const index = await (await b.get(`${first.branches[0]!.prefix}index.json`))!.json() as BranchIndex
    expect(index).toMatchObject({ stats: { total: 3, totalKeys: 2 }, files: { 'com.apple.dock': 0, 'passcode.settings': 1 } })
    expect(b.objects.has(`${first.branches[0]!.prefix}detail/com.apple.MCX(WiFi).json`)).toBe(true)
    expect(index.aliases['com.apple.configuration.passcode.settings']).toBe('passcode.settings')
    const detail = await (await b.get(`${first.branches[0]!.prefix}detail/passcode.settings.json`))!.json()
    expect(detail.examples[0].files[0].text).toBe('{"Type":"x"}')

    b.age()
    expect(await run(b, source({ release: '1', seed: '3' }))).toMatchObject({ unchanged: ['release'], updated: [{ branch: 'seed' }] })
    expect(b.versions().size).toBe(3) // the replaced version stays for pages still using the old manifest

    expect(await run(b, source({ release: '1' }))).toMatchObject({ removed: ['seed'], unchanged: ['release'] })
    const { lastUpdated } = await b.manifest()
    b.age()
    await run(b, source({ release: '1' }))
    expect(b.versions().size).toBe(1)
    expect((await b.manifest()).lastUpdated).toBe(lastUpdated)
  })
  it('keeps the last good data when an update is empty or fails', async () => {
    const b = new FakeBucket()
    await run(b, source({ release: '1' }))
    const before = (await b.manifest()).branches
    expect((await run(b, source({ release: '2' }, []))).failed[0]!.error).toMatch(/Only 0 policies found, there were 3/)
    expect((await b.manifest()).branches).toEqual(before)
    await expect(run(b, { ...source({}), listBranches: async () => { throw new Error('offline') } })).rejects.toThrow('offline')
    await expect(run(b, source({ other: '1' }))).rejects.toThrow(/no release branch/)
    expect((await b.manifest()).branches).toEqual(before)
  })
  it('fails outright if there has never been any data', async () => {
    const b = new FakeBucket()
    await expect(run(b, source({ release: '1' }, []))).rejects.toThrow(/No data for the release branch/)
    expect(b.objects.has(MANIFEST_KEY)).toBe(false)
  })
})
