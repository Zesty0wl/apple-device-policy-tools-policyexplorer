import { relatedPolicies } from '../src/lib/related'
import { sampleProblem } from '../src/lib/sampleCheck'
import type { PolicySummary } from '../src/lib/policyTypes'
import { describe, expect, it } from 'vitest'
import { settingRows } from '../src/lib/policyRows'
import type { PolicyDefinition, PolicyKey } from '../src/lib/policyTypes'
import { parseBlocks, parseInline, plainText } from '../src/lib/richText'
import { recipes } from '../src/lib/recipes'
import { buildStarters, type Starter } from '../src/lib/starter'

const key = (name: string, type: string, rest: Partial<PolicyKey> = {}): PolicyKey => ({ key: name, type, presence: 'optional', content: '', ...rest })
const policy = (payloadkeys: PolicyKey[], payload: Partial<PolicyDefinition['payload']> = { payloadtype: 'com.apple.test' }): PolicyDefinition => ({
  title: 'Test & more', description: '', payloadkeys,
  payload: { supportedOS: { iOS: { introduced: '4.0', supervised: false }, macOS: { introduced: '10.7' }, tvOS: { introduced: 'n/a' } }, ...payload },
})

describe('settings on the policy page', () => {
  it('works out platforms and needs from everything a setting is inside', () => {
    const rows = settingRows(policy([
      key('plain', '<string>'),
      key('box', '<dictionary>', {
        supportedOS: { iOS: { supervised: true }, macOS: { introduced: 'n/a' } },
        subkeys: [key('inner', '<integer>', { presence: 'required', default: 0, range: { min: 0 }, rangelist: [0, 1] })],
      }),
    ]))
    expect(rows.map(r => [r.id, r.parents, r.sameAs, r.needs])).toEqual([
      ['plain', [], 'policy', []], ['box', [], undefined, ['Supervised']], ['box.inner', ['box'], 'parent', ['Supervised']],
    ])
    expect(rows[2]).toMatchObject({ platforms: [{ os: 'iOS', introduced: '4.0' }], required: true, default: '0' })
    expect(rows[2]!.rules).toEqual([{ label: 'Allowed values', values: ['0', '1'] }, { label: 'Range', values: ['0 or more'] }])
  })
  it('gives repeated names their own address and stops at structures that contain themselves', () => {
    const folder: PolicyKey = key('Folder', '<dictionary>', { subkeys: [] })
    folder.subkeys = [key('Name', '<string>'), folder]
    const rows = settingRows(policy([key('a', '<string>'), key('a', '<integer>'), folder]))
    expect(rows.map(r => r.id)).toEqual(['a', 'a~2', 'Folder', 'Folder.Name', 'Folder.Folder'])
    expect(rows.at(-1)!.content).toMatch(/can be nested/)
  })
})

describe('starter files', () => {
  const keys = [
    key('On', '<boolean>', { presence: 'required', default: false }),
    key('Mode', '<string>', { presence: 'required', rangelist: ['a<b', 'c'] }),
    key('Size', '<real>', { presence: 'required', range: { min: 1 } }),
    key('List', '<array>', { presence: 'required', subkeys: [key('Item', '<dictionary>', { subkeys: [key('Cert', '<data>', { presence: 'required' }), key('Skip', '<string>')] })] }),
    key('Skipped', '<string>'),
  ]
  it('writes a profile', () => {
    const [{ text, size }] = buildStarters(policy(keys)) as [Starter]
    expect(size).toBe(4)
    for (const part of ['<false/>', 'a&lt;b', '<real>1</real>', '<data>UkVQTEFDRQ==</data>', '<string>Test &amp; more</string>', '<string>com.apple.test</string>']) expect(text).toContain(part)
    expect(text).not.toContain('Skip')
  })
  it('writes a declaration, and nothing for reference pages', () => {
    const [{ text, format }] = buildStarters(policy(keys, { payloadtype: undefined, declarationtype: 'com.apple.configuration.test' })) as [Starter]
    expect(format).toBe('json')
    expect(JSON.parse(text)).toMatchObject({ Type: 'com.apple.configuration.test', Payload: { On: false, Mode: 'a<b', Size: 1, List: [{ Cert: 'UkVQTEFDRQ==' }] } })
    expect(buildStarters(policy(keys, { payloadtype: 'CommonPayloadKeys' }))).toEqual([])
  })
  it('offers a ready-made sample only while Apple still defines every key in it', () => {
    const type = 'com.apple.system-extension-policy'
    const any = key('ANY', '<array>', { subkeys: [key('Item', '<string>')] })
    expect(recipes(type, [key('AllowedSystemExtensions', '<dictionary>', { subkeys: [any] })])).toHaveLength(1)
    expect(recipes('com.apple.firstethernet.managed', [key('ANY', '<any>')])[0]?.values.Interface).toBe('FirstEthernet')
    expect(recipes(type, [key('Renamed', '<dictionary>', { subkeys: [any] })])).toEqual([])
  })
})

describe("Apple's descriptions", () => {
  it('splits text into blocks', () => {
    expect(parseBlocks('One\ntwo\n\n* a\n  more\n* `b`\n\n> Note:\n> careful\n\n1. x\n\n``` json\n{\n```\n| A | B |\n|---|---|\n| 1 | 2 |')).toEqual([
      { type: 'p', text: 'One two' },
      { type: 'list', ordered: false, items: [{ text: 'a more', level: 0 }, { text: '`b`', level: 0 }] },
      { type: 'note', text: 'Note: careful' },
      { type: 'list', ordered: true, items: [{ text: 'x', level: 0 }] },
      { type: 'code', text: '{' },
      { type: 'table', head: ['A', 'B'], rows: [['1', '2']] },
    ])
  })
  it('reads code, bold and web links, and leaves anything else alone', () => {
    expect(parseInline('If `x`, **do** [this](https://a.b/c) not [that](javascript:1)').map(p => p.type)).toEqual(['text', 'code', 'text', 'bold', 'text', 'link', 'text'])
    expect(plainText('If `x`,\n**do** it')).toBe('If x, do it')
  })
})

describe("Apple's examples and links", () => {
  it('warns when an example turns Gatekeeper off or uses a deprecated setting', () => {
    const file = (body: string) => `<plist><dict><key>PayloadContent</key><array><dict>${body}<key>PayloadType</key><string>com.test</string></dict></array><key>PayloadType</key><string>Configuration</string></dict></plist>`
    expect(sampleProblem(file('<key>EnableAssessment</key>\n<false/>'), 'com.test', [key('EnableAssessment', '<boolean>')])).toMatch(/turns Gatekeeper off/)
    expect(sampleProblem(file('<key>Old</key><true/>'), 'com.test', [key('Old', '<boolean>', { supportedOS: { iOS: { deprecated: '27.0' } } })])).toMatch(/Old \(deprecated in iOS 27.0\)/)
    expect(sampleProblem(file('<key>Fine</key><true/>'), 'com.test', [key('Fine', '<boolean>')])).toBeUndefined()
    expect(sampleProblem(file('<key>Level</key><true/><key>Extra</key><string>a</string>'), 'com.test', [key('Level', '<integer>'), key('Name', '<string>', { presence: 'required' })])).toMatch(/leaves out Name.*has Extra.*gives Level/)
  })
  it('links the FileVault recovery key to certificates, not device identities', () => {
    const summary = (payloadType: string, keys: string[] = []) => ({ payloadType, title: payloadType, supportedOS: ['macOS'], keys: keys.map(k => ({ key: k })) }) as unknown as PolicySummary
    const policies = [summary('com.apple.MCX.FileVault2', ['PayloadCertificateUUID']), summary('com.apple.wifi.managed', ['PayloadCertificateUUID']), summary('com.apple.security.scep'), summary('com.apple.security.pkcs1')]
    expect(relatedPolicies('com.apple.MCX.FileVault2', [], policies).uses.map(p => p.id)).toEqual(['com.apple.security.pkcs1'])
    expect(relatedPolicies('com.apple.wifi.managed', [], policies).uses.map(p => p.id)).toEqual(['com.apple.security.scep'])
  })
})
