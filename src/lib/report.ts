import { PLATFORMS, type Platform } from './availability'
import { equivalents } from './equivalents'
import type { PolicySummary } from './policyTypes'
import { plainText } from './richText'
import { displayTitle } from './utils'
import { compareVersions } from './versions'

// What Apple added, deprecated and removed in one OS version, or in every update to a major version ("27").

export type Change = 'new' | 'deprecated' | 'removed'
export const CHANGES: Change[] = ['new', 'deprecated', 'removed']
export const CHANGE_LABELS: Record<Change, string> = { new: 'New', deprecated: 'Deprecated', removed: 'Removed' }

export interface ReportKey { key: string; title: string; summary: string; version: string }
export interface ReportPolicy {
  title: string
  payloadType: string
  identifier: string
  category: string
  platforms: string[]
  fileUrl?: string
  /** Set if the whole policy changed. Only settings that changed in a different update are listed then. */
  version?: string
  summary: string
  /** For something deprecated or removed: what does the same job now. */
  newer: Array<{ id: string; title: string }>
  keys: ReportKey[]
}
export interface Report {
  os: Platform
  version: string
  /** A version that was asked for but has no changes, or doesn't exist. */
  unknownVersion?: string
  /** Every version with a change, newest first. */
  versions: string[]
  changes: Record<Change, ReportPolicy[]>
}

const FIELDS = {
  new: { policy: 'payloadIntroduced', key: 'introduced' },
  deprecated: { policy: 'payloadDeprecated', key: 'deprecated' },
  removed: { policy: 'payloadRemoved', key: 'removed' },
} as const

const majorOf = (version: string) => version.split('.')[0]!
/** "27" means every update to version 27; "27.0" means only that one. */
export const isMajor = (version: string) => !version.includes('.')
export const versionLabel = (os: string, version: string) => (isMajor(version) ? `${os} ${version}, all updates` : `${os} ${version}`)

const shorten = (text: string, length = 180) => {
  const plain = plainText(text.split(/\n\s*\n/)[0] ?? '')
  return plain.length <= length ? plain : `${plain.slice(0, plain.lastIndexOf(' ', length))}…`
}

const inFull = (text: string) => shorten(text.replace(/\n\s*\n/g, ' '), 600)

export function buildReport(policies: PolicySummary[], requestedOS?: string, requestedVersion?: string): Report {
  const os = PLATFORMS.find(p => p === requestedOS) ?? 'iOS'
  const found = new Set<string>()
  for (const p of policies) {
    for (const { policy, key } of Object.values(FIELDS)) {
      for (const v of [p[policy]?.[os], ...p.keys.map(k => k[key]?.[os])]) if (v) found.add(v)
    }
  }
  const versions = [...found].sort((a, b) => compareVersions(b, a))
  const known = requestedVersion && (versions.includes(requestedVersion) || (isMajor(requestedVersion) && versions.some(v => majorOf(v) === requestedVersion)))
  const version = known ? requestedVersion : versions[0] ? majorOf(versions[0]) : ''
  const matches = (v: string | undefined): v is string => !!v && (v === version || (isMajor(version) && majorOf(v) === version))

  const changes = Object.fromEntries(CHANGES.map(change => {
    const { policy: policyField, key: keyField } = FIELDS[change]
    const list: ReportPolicy[] = []
    for (const p of policies) {
      const whole = p[policyField]?.[os]
      const isWhole = matches(whole)
      const keys = p.keys.flatMap(k => {
        const v = k[keyField]?.[os]
        return matches(v) && !(isWhole && v === whole) ? [{ key: k.key, title: k.title === k.key || k.key.endsWith(`.${k.title}`) ? '' : k.title, summary: (change === 'new' ? shorten : inFull)(k.content), version: v }] : []
      })
      if (!isWhole && !keys.length) continue
      // If a setting is new, everything inside it is too.
      const names = new Set(keys.map(k => k.key))
      const outer = keys.filter(k => !k.key.split('.').some((_, i, parts) => i > 0 && names.has(parts.slice(0, i).join('.'))))
      list.push({
        title: displayTitle(p.title), payloadType: p.payloadType, identifier: p.identifier ?? p.payloadType, category: p.category, platforms: p.supportedOS,
        fileUrl: p.fileUrl, version: isWhole ? whole : undefined, newer: change === 'new' ? [] : equivalents(p.payloadType).flatMap(id => policies.filter(q => q.payloadType === id).map(q => ({ id, title: displayTitle(q.title) }))), summary: shorten(p.description), keys: outer,
      })
    }
    // Whole policies first, then those with changed settings.
    return [change, list.sort((a, b) => Number(!!b.version) - Number(!!a.version) || a.title.localeCompare(b.title))]
  })) as Record<Change, ReportPolicy[]>

  return { os, version, unknownVersion: requestedVersion && !known ? requestedVersion.slice(0, 12) : undefined, versions, changes }
}

/** Choices for a version menu: each major version, followed by its updates. */
export function versionChoices(versions: string[]): Array<{ major: string; updates: string[] }> {
  const groups = new Map<string, string[]>()
  for (const v of versions) groups.set(majorOf(v), [...(groups.get(majorOf(v)) ?? []), v])
  return [...groups].map(([major, updates]) => ({ major, updates: updates.filter(v => !isMajor(v)) }))
}

const count = (n: number, one: string) => `${n} ${n === 1 ? one : one.replace(/y$/, 'ie') + 's'}`
export function changeSummary(list: ReportPolicy[]): string {
  const whole = list.filter(p => p.version).length
  const keys = list.reduce((n, p) => n + p.keys.length, 0)
  return [whole && count(whole, 'policy'), keys && count(keys, 'setting')].filter(Boolean).join(' and ')
}

const cell = (text: string) => text.replace(/\|/g, '\\|').replace(/\n/g, ' ')

export function reportMarkdown(report: Report, shown: Change[], branch: string, date: string, link: (type: string, key?: string) => string): string {
  const lines = [`# Device management changes in ${versionLabel(report.os, report.version)}`, '', `Source: Apple's device-management repository, ${branch} branch. Generated ${date}.`]
  for (const change of shown) {
    const list = report.changes[change]
    if (!list.length) continue
    lines.push('', `## ${CHANGE_LABELS[change]}`, '', '| Policy | Identifier | Setting | Version | Description |', '| --- | --- | --- | --- | --- |')
    for (const p of list) {
      const name = `[${cell(p.title)}](${link(p.payloadType)})`
      if (p.version) lines.push(`| ${name} | \`${p.identifier}\` | Whole policy | ${p.version} | ${cell(p.summary)}${p.newer.length ? ` Newer: ${p.newer.map(n => `[${cell(n.title)}](${link(n.id)})`).join(', ')}.` : ''} |`)
      for (const k of p.keys) lines.push(`| ${name} | \`${p.identifier}\` | [\`${k.key}\`](${link(p.payloadType, k.key)}) | ${k.version} | ${cell(k.summary || k.title)} |`)
    }
  }
  return `${lines.join('\n')}\n`
}

// Spreadsheets run cells that start with these as formulas.
const csvCell = (text: string) => {
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

export function reportCsv(report: Report, shown: Change[], link: (type: string, key?: string) => string): string {
  const rows = [['Change', 'Policy', 'Identifier', 'Category', 'Platforms', 'Setting', 'Setting title', 'Version', 'Description', 'Link']]
  for (const change of shown) {
    for (const p of report.changes[change]) {
      const start = [CHANGE_LABELS[change], p.title, p.identifier, p.category, p.platforms.join(' ')]
      if (p.version) rows.push([...start, '', '', p.version, p.summary, link(p.payloadType)])
      for (const k of p.keys) rows.push([...start, k.key, k.title, k.version, k.summary, link(p.payloadType, k.key)])
    }
  }
  return `\uFEFF${rows.map(r => r.map(csvCell).join(',')).join('\r\n')}\r\n`
}
