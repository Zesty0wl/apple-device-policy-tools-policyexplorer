import { describe, expect, it } from 'vitest'
import { recordedAddress } from '../src/lib/analytics'
import { availability, inheritSupport } from '../src/lib/availability'
import { filterPolicies, getMatchingKeys, resolveSearch } from '../src/lib/policyFilter'
import { filterQuery, initialMatches, listItem, readFilters, searchIndex, withIndex } from '../src/lib/policyList'
import { relatedPolicies } from '../src/lib/related'
import { sampleProblem } from '../src/lib/sampleCheck'
import type { PolicySummary } from '../src/lib/policyTypes'

describe('page names in analytics', () => {
  const at = (path: string) => recordedAddress(`https://example.com/policy-explorer${path}`).replace('https://example.com/policy-explorer', '')
  it('gives each policy its own page, and keeps campaign tags', () => {
    expect(at('/detail?type=com.apple.wifi.managed&utm_source=news')).toBe('/detail/com.apple.wifi.managed?type=com.apple.wifi.managed&utm_source=news')
    expect(at('/detail/?type=a%2Fb')).toBe('/detail/a%2Fb?type=a%2Fb')
  })
  it('leaves other pages alone', () => {
    for (const path of ['', '?search=wifi', '/detail', '/report?type=x', '/for-agents']) expect(at(path)).toBe(path)
  })
})

describe('related policies', () => {
  it('lists each policy once, under its strongest link', () => {
    const p = (payloadType: string): PolicySummary => ({ title: `T:${payloadType}`, payloadType, description: '', supportedOS: [], keyCount: 0, keys: [], category: '' })
    const link = (kind: 'asset' | 'reference', source: string, target: string, evidence: string[]) => ({ id: `${kind}:${source}:${target}`, kind, source, target, evidence })
    const r = relatedPolicies('a', [link('reference', 'a', 'b', ['b']), link('asset', 'a', 'b', ['x.y']), link('reference', 'c', 'a', ['a']), link('reference', 'b', 'c', ['c'])], ['a', 'b', 'c'].map(p))
    expect(r.uses).toEqual([{ id: 'b', title: 'T: b', identifier: 'b', deprecated: false, settings: ['x.y'] }])
    expect([r.mentions, r.usedBy, r.mentionedBy.map(m => m.id)]).toEqual([[], [], ['c']])
  })
})

describe('platform availability', () => {
  const payload = {
    iOS: { introduced: '4.0', supervised: false, allowmanualinstall: true, userenrollment: { mode: 'allowed' } },
    macOS: { introduced: '10.7', allowmanualinstall: true },
    tvOS: { introduced: '9.0' },
    watchOS: { introduced: 'n/a' },
  }
  it('lets a key change single values and inherit the rest', () => {
    const key = { iOS: { supervised: true, userenrollment: { mode: 'forbidden' } }, macOS: { introduced: '10.11' }, tvOS: { introduced: 'n/a' } }
    expect(availability(inheritSupport(payload, key))).toMatchObject([
      { os: 'iOS', introduced: '4.0', supervised: true, manualInstall: true, userEnrollment: 'forbidden' },
      { os: 'macOS', introduced: '10.11', supervised: false, manualInstall: true },
    ])
    expect(payload.iOS.supervised).toBe(false)
  })
  it('reads what declarations need', () => {
    expect(availability({ iOS: { introduced: '27.0', 'allowed-enrollments': ['supervised'], 'allowed-scopes': ['system'] } })[0])
      .toMatchObject({ supervised: true, manualInstall: undefined, enrollments: ['supervised'], scopes: ['system'] })
    expect(availability({ iOS: { introduced: '15.0', 'allowed-enrollments': ['supervised', 'device'] } })[0]!.supervised).toBe(false)
  })
  it('copes with nothing', () => expect([availability(undefined), inheritSupport(undefined, undefined)]).toEqual([[], undefined]))
})

describe('searching', () => {
  const policy = (title: string, payloadType: string, rest: Partial<PolicySummary> = {}): PolicySummary => ({
    title, payloadType, identifier: payloadType, description: '', supportedOS: ['iOS', 'macOS'], keyCount: 0, keys: [], category: 'Configuration Profile', ...rest,
  })
  const all = [
    policy('Asset', 'credential', { description: 'Also mentions restrictions.' }),
    policy('Passcode', 'passcode.settings', { identifier: 'com.apple.configuration.passcode.settings', category: 'Declarative Configuration' }),
    policy('Restrictions', 'com.apple.applicationaccess', {
      isDeprecated: true, payloadDeprecated: { iOS: '27.0' },
      keys: [
        { key: 'ratingApps', title: 'Ratings', content: 'Camera apps.' },
        { key: 'allowCamera', title: 'Allow camera', content: 'If `false`, disables the camera.' },
      ],
    }),
    policy('Privacy', 'com.apple.TCC.configuration-profile-policy'),
    policy('Wi-Fi', 'com.apple.wifi.managed', { keys: [{ key: 'Password', title: 'Password', content: 'The network password.', isNew: true, newOSInfo: 'iOS 27.0' }] }),
  ]
  const find = (searchTerm: string, rest = {}) => filterPolicies(all, { searchTerm, ...rest }).map(p => p.title)

  it('finds identifiers, names, keys and common names', () => {
    expect(find('com.apple.configuration.passcode.settings')).toEqual(['Passcode'])
    expect(find('passcode.settings')).toEqual(['Passcode'])
    expect(find('wifi')).toEqual(['Wi-Fi'])
    expect(find('wi-fi password')).toEqual(['Wi-Fi'])
    expect(find('camera allow')).toEqual(['Restrictions'])
    expect(find('full disk access')).toEqual(['Privacy'])
    expect(find('wifi banana')).toEqual([])
  })
  it('puts the best match first and keeps the order without a search', () => {
    expect(find('restrictions')).toEqual(['Restrictions', 'Asset'])
    expect(find('  ')).toHaveLength(5)
    expect(getMatchingKeys(all[2]!, 'camera').map(k => k.key)).toEqual(['allowCamera', 'ratingApps'])
    expect(getMatchingKeys(all[4]!, 'wifi password')).toHaveLength(1)
  })
  it("leaves out settings that match only because of what they're inside", () => {
    const nested = policy('P', 'p', { keys: ['Camera', 'Camera.Allowed', 'Camera.Identifier'].map(key => ({ key, title: '', content: '' })) })
    expect(getMatchingKeys(nested, 'camera').map(k => k.key)).toEqual(['Camera'])
    expect(getMatchingKeys(nested, 'camera allowed').map(k => k.key)).toEqual(['Camera.Allowed'])
  })
  it('filters by platform, type and status', () => {
    expect(find('', { selectedCategory: 'Declarative' })).toEqual(['Passcode'])
    expect(find('', { statusFilter: 'new', selectedOS: 'iOS' })).toEqual(['Wi-Fi'])
    expect(find('', { statusFilter: 'new', selectedOS: 'macOS' })).toEqual([])
    expect(find('', { statusFilter: 'deprecated', selectedOS: 'macOS' })).toEqual([])
    expect(find('', { statusFilter: 'deprecated' })).toEqual(['Restrictions'])
  })
  it('gives the same answers from the small list once the setting text has loaded', () => {
    const list = all.map(listItem)
    expect(JSON.stringify(list)).not.toContain('disables the camera')
    const full = withIndex(list, searchIndex(all))
    for (const searchTerm of ['camera', 'wifi password', 'restrictions']) {
      const expected = filterPolicies(all, { searchTerm }).map(p => p.payloadType)
      expect(filterPolicies(full, { searchTerm }).map(p => p.payloadType)).toEqual(expected)
      expect(initialMatches(all, searchTerm).ids).toEqual(expected)
    }
    expect(filterPolicies(list, { statusFilter: 'new' }).map(p => p.title)).toEqual(['Wi-Fi'])
    expect(filterPolicies(full, { statusFilter: 'new' }).map(p => p.title)).toEqual(['Wi-Fi'])
  })
  it('keeps filters in the address and ignores bad ones', () => {
    const filters = { search: 'wi-fi & more', os: 'macOS', category: 'Declarative', status: 'new' as const }
    const query = filterQuery(filters, 'seed_x')
    expect(query.get('branch')).toBe('seed_x')
    expect(readFilters(n => query.get(n))).toEqual(filters)
    expect(readFilters(n => ({ os: 'Android', status: 'x' })[n])).toEqual({ search: '', os: '', category: '', status: 'all' })
  })
  it('corrects typing mistakes, and drops words like "block", only when nothing else is found', () => {
    expect(resolveSearch(all, 'camera')).toBe('camera')
    expect(resolveSearch(all, 'cmaera')).toBe('camera')
    expect(resolveSearch(all, 'how to block restrictions')).toBe('restrictions')
    expect(resolveSearch(all, 'zzzzzz')).toBe('zzzzzz')
    expect(initialMatches(all, 'restirctions')).toMatchObject({ term: 'restirctions', used: 'restrictions' })
  })
  it('puts removed policies last, unless asked for by identifier', () => {
    const old = policy('Update', 'com.apple.old', { supportedOS: ['macOS'], payloadRemoved: { macOS: '27.0' } })
    const now = policy('Update:Settings', 'update.settings', { supportedOS: ['macOS'] })
    expect(filterPolicies([old, now], { searchTerm: 'update' })[0]).toBe(now)
    expect(filterPolicies([old, now], { searchTerm: 'com.apple.old' })[0]).toBe(old)
  })
})

describe("Apple's samples", () => {
  const profile = (type: string) => `<plist><dict><key>PayloadContent</key><array><dict><key>PayloadType</key><string>${type}</string></dict></array><key>PayloadType</key><string>Configuration</string></dict></plist>`
  it('says what is wrong with one', () => {
    expect(sampleProblem(profile('a'), 'a')).toBeUndefined()
    expect(sampleProblem(profile('b'), 'a')).toMatch(/is b, not a/)
    expect(sampleProblem(`<key>New item</key>${profile('a')}`, 'a')).toMatch(/New item/)
    expect(sampleProblem('{"Type":"a"}', 'a')).toBeUndefined()
    expect(sampleProblem('"x": 1', 'a')).toMatch(/part of/)
  })
})
