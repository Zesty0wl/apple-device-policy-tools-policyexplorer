import type { PolicyDefinition, PolicyKey } from './policyTypes'
import { Base64, recipes, uuid, type Recipe } from './recipes'

// Writes sample profiles and declarations.

/** Swapped for new UUIDs in the browser, so no two people get the same ones. */
export const UUID_MARK = /UUID-GOES-HERE-\d/g

const isRequired = (key: PolicyKey) => key.presence === 'required'

function sample(key: PolicyKey, depth = 0): unknown {
  if (key.default !== undefined && key.default !== null) return key.default
  if (key.rangelist?.length) return key.rangelist[0]
  switch (key.type) {
    case '<boolean>': return true
    case '<integer>': return key.range?.min ?? 1
    case '<real>': return new Real(key.range?.min ?? 1)
    case '<array>': {
      const item = key.subkeys?.[0]
      return item && depth < 6 ? [sample(item, depth + 1)] : []
    }
    case '<dictionary>': return depth < 6 ? requiredValues(key.subkeys, depth + 1) : {}
    case '<data>': return new Base64('UkVQTEFDRQ==')
    case '<date>': return new PlistDate('2030-01-01T00:00:00Z')
    default: return 'REPLACE'
  }
}

class Real { constructor(readonly value: number) {} toJSON() { return this.value } }
class PlistDate { constructor(readonly text: string) {} toJSON() { return this.text } }

function requiredValues(keys: PolicyKey[] | undefined, depth = 0): Record<string, unknown> {
  return Object.fromEntries((keys ?? []).filter(isRequired).map(k => [k.key, sample(k, depth)]))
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

export interface Starter {
  name: string
  note: string
  format: 'mobileconfig' | 'json'
  text: string
  /** How many settings are in it. */
  size: number
}

const ACTIVATION = 'A device applies it only when an activation (com.apple.activation.simple) lists its Identifier. Most device management services add that for you.'

/** Ready-made samples if there are any, otherwise one with just the required settings. None for Apple's reference pages. */
export function buildStarters(policy: PolicyDefinition): Starter[] {
  const { payloadtype, declarationtype } = policy.payload
  const identifier = declarationtype ?? payloadtype ?? ''
  if (!declarationtype && !/^(com\.|\.Global)/.test(identifier)) return []
  const values = requiredValues(policy.payloadkeys)
  const known = recipes(identifier, policy.payloadkeys)
  const generic: Recipe = {
    name: 'Starter with required settings only',
    note: Object.keys(values).length ? 'Has every setting Apple marks as required.' : 'Apple marks nothing here as required, so add the settings you want.',
    values,
  }
  return (known.length ? known : [generic]).map(recipe => {
    const size = Object.keys(recipe.values).length
    if (declarationtype) {
      return {
        name: recipe.name, format: 'json', size,
        note: [recipe.note, 'Change any placeholder values before you use it.', declarationtype.startsWith('com.apple.configuration.') && ACTIVATION].filter(Boolean).join(' '),
        text: JSON.stringify({ Type: declarationtype, Identifier: uuid(1), ServerToken: uuid(2), Payload: recipe.values }, null, 2),
      }
    }
    return {
      name: recipe.name, format: 'mobileconfig', size,
      note: `${recipe.note} Change the placeholder values, and anything that starts with com.example, before you use it.`,
      text: profile(policy.title, [
        { ...recipe.values, PayloadType: identifier, PayloadUUID: uuid(1), PayloadDisplayName: policy.title },
        ...(recipe.alongside ?? []),
      ]),
    }
  })
}

function profile(title: string, payloads: Array<Record<string, unknown> & { PayloadType: string }>): string {
  const content = {
    PayloadContent: payloads.map(p => ({ ...p, PayloadVersion: 1, PayloadIdentifier: `com.example.${p.PayloadType.replace(/^(com\.apple\.|\.)/, '')}` })),
    PayloadDisplayName: title,
    PayloadIdentifier: 'com.example.profile',
    PayloadType: 'Configuration',
    PayloadUUID: uuid(2),
    PayloadVersion: 1,
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0">\n${plist(content)}\n</plist>\n`
}
