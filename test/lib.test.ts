import { describe, expect, it } from 'vitest'
import { availability, inheritSupport } from '../src/lib/availability'
import { filterPolicies, getMatchingKeys } from '../src/lib/policyFilter'
import type { PolicySummary } from '../src/lib/policyTypes'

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
  it('filters by platform, type and status', () => {
    expect(find('', { selectedCategory: 'Declarative' })).toEqual(['Passcode'])
    expect(find('', { statusFilter: 'new', selectedOS: 'iOS' })).toEqual(['Wi-Fi'])
    expect(find('', { statusFilter: 'new', selectedOS: 'macOS' })).toEqual([])
    expect(find('', { statusFilter: 'deprecated', selectedOS: 'macOS' })).toEqual([])
    expect(find('', { statusFilter: 'deprecated' })).toEqual(['Restrictions'])
  })
})
