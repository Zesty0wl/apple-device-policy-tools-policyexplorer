import type { PolicyDefinition, PolicyKey } from './policyTypes'

// Writes the smallest profile or declaration that has every setting Apple marks as required.

/** Swapped for new UUIDs in the browser, so no two people get the same ones. */
export const UUID_MARK = /UUID-GOES-HERE-\d/g
const uuid = (n: number) => `UUID-GOES-HERE-${n}`

const isRequired = (key: PolicyKey) => key.presence === 'required'

type Extra = Record<string, unknown>

// Policies whose required settings alone do nothing useful. These optional ones make the starter a working example.
// A value of undefined means "as usual for its type".
const EXTRAS: Record<string, { note: string; keys: Extra }> = {
  'com.apple.TCC.configuration-profile-policy': {
    note: 'Gives one app full disk access. For another permission, swap SystemPolicyAllFiles for its key. Get the code requirement with codesign -dr - /path/to/App.app.',
    keys: { 'Services.SystemPolicyAllFiles': undefined, 'Services.SystemPolicyAllFiles.IdentityDict.Allowed': true },
  },
  'com.apple.wifi.managed': {
    note: 'Joins a network with a shared password. For a certificate instead, use EAPClientConfiguration, and set PayloadCertificateUUID to the PayloadUUID of a certificate payload in the same profile.',
    keys: { SSID_STR: undefined, EncryptionType: 'WPA2', Password: undefined, AutoJoin: true },
  },
}

function sample(key: PolicyKey, extra: Extra, path: string, depth = 0): unknown {
  if (extra[path] !== undefined) return extra[path]
  if (key.default !== undefined && key.default !== null) return key.default
  if (key.rangelist?.length) return key.rangelist[0]
  switch (key.type) {
    case '<boolean>': return true
    case '<integer>': return key.range?.min ?? 1
    case '<real>': return new Real(key.range?.min ?? 1)
    case '<array>': {
      const item = key.subkeys?.[0]
      return item && depth < 6 ? [sample(item, extra, `${path}.${item.key}`, depth + 1)] : []
    }
    case '<dictionary>': return depth < 6 ? requiredValues(key.subkeys, extra, `${path}.`, depth + 1) : {}
    case '<data>': return new Base64('UkVQTEFDRQ==')
    case '<date>': return new PlistDate('2030-01-01T00:00:00Z')
    default: return 'REPLACE'
  }
}

class Real { constructor(readonly value: number) {} toJSON() { return this.value } }
class Base64 { constructor(readonly text: string) {} toJSON() { return this.text } }
class PlistDate { constructor(readonly text: string) {} toJSON() { return this.text } }

function requiredValues(keys: PolicyKey[] | undefined, extra: Extra, path = '', depth = 0): Record<string, unknown> {
  return Object.fromEntries((keys ?? []).filter(k => isRequired(k) || path + k.key in extra).map(k => [k.key, sample(k, extra, path + k.key, depth)]))
}

const escapeXml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

function plist(value: unknown, indent = ''): string {
  if (typeof value === 'boolean') return `${indent}<${value}/>`
  if (value instanceof Real) return `${indent}<real>${value.value}</real>`
  if (typeof value === 'number') return `${indent}<${Number.isInteger(value) ? 'integer' : 'real'}>${value}</${Number.isInteger(value) ? 'integer' : 'real'}>`
  if (value instanceof Base64) return `${indent}<data>${value.text}</data>`
  if (value instanceof PlistDate) return `${indent}<date>${value.text}</date>`
  if (Array.isArray(value)) return value.length ? `${indent}<array>\n${value.map(v => plist(v, `${indent}\t`)).join('\n')}\n${indent}</array>` : `${indent}<array/>`
  if (value && typeof value === 'object') {
    const entries = Object.entries(value)
    if (!entries.length) return `${indent}<dict/>`
    return `${indent}<dict>\n${entries.map(([k, v]) => `${indent}\t<key>${escapeXml(k)}</key>\n${plist(v, `${indent}\t`)}`).join('\n')}\n${indent}</dict>`
  }
  return `${indent}<string>${escapeXml(String(value))}</string>`
}

export interface Starter { format: 'mobileconfig' | 'json'; text: string; required: number; note?: string }

/** Null for Apple's reference pages, which describe keys that aren't a payload of their own. */
export function buildStarter(policy: PolicyDefinition): Starter | null {
  const { payloadtype, declarationtype } = policy.payload
  const extras = EXTRAS[payloadtype ?? '']
  const values = requiredValues(policy.payloadkeys, extras?.keys ?? {})
  const required = Object.keys(values).length
  const note = extras?.note
  if (declarationtype) {
    return { format: 'json', required, note, text: JSON.stringify({ Type: declarationtype, Identifier: uuid(1), ServerToken: uuid(2), Payload: values }, null, 2) }
  }
  if (!payloadtype || !/^(com\.|\.Global)/.test(payloadtype)) return null
  const profile = {
    PayloadContent: [{
      ...values,
      PayloadType: payloadtype,
      PayloadVersion: 1,
      PayloadIdentifier: `com.example.${payloadtype.replace(/^(com\.apple\.|\.)/, '')}`,
      PayloadUUID: uuid(1),
      PayloadDisplayName: policy.title,
    }],
    PayloadDisplayName: policy.title,
    PayloadIdentifier: 'com.example.profile',
    PayloadType: 'Configuration',
    PayloadUUID: uuid(2),
    PayloadVersion: 1,
  }
  return {
    format: 'mobileconfig',
    required,
    note,
    text: `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0">\n${plist(profile)}\n</plist>\n`,
  }
}
