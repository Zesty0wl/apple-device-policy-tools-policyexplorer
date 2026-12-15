import type { PolicySummary } from './policyTypes'

export const GRAPH_GROUPS = [
  { id: 'security', label: 'Security & privacy', color: '#be4163' },
  { id: 'network', label: 'Network', color: '#087f8c' },
  { id: 'accounts', label: 'Accounts & identity', color: '#326ac4' },
  { id: 'apps', label: 'Apps & content', color: '#ba6819' },
  { id: 'device', label: 'Device experience', color: '#8351b4' },
  { id: 'updates', label: 'Software updates', color: '#39804c' },
  { id: 'management', label: 'Management', color: '#5c6879' },
] as const

export type GraphGroupId = typeof GRAPH_GROUPS[number]['id']
export type RelationshipKind = 'asset' | 'reference' | 'status'

export interface PolicyRelationship {
  id: string
  source: string
  target: string
  kind: RelationshipKind
  evidence: string[]
}

export interface GraphPolicy extends PolicySummary {
  group: GraphGroupId
  connections: number
}

export interface PolicyGraphData {
  policies: GraphPolicy[]
  relationships: PolicyRelationship[]
}

interface SourceKey {
  key: string
  content?: string
  assettypes?: string[]
  subkeys?: SourceKey[]
}

export interface GraphSource {
  id: string
  document: {
    description?: string
    payload?: { content?: string; payloadtype?: string; declarationtype?: string }
    payloadkeys?: SourceKey[]
    notes?: unknown
    'related-status-items'?: Array<{ 'status-items'?: string[] }>
  }
}

export const RELATIONSHIP_LABELS: Record<RelationshipKind, string> = {
  asset: 'Accepts asset type',
  reference: 'Apple documentation reference',
  status: 'Shared status definition',
}

export function getGraphGroup(policy: Pick<PolicySummary, 'title' | 'payloadType'>): GraphGroupId {
  const name = `${policy.title} ${policy.payloadType}`.toLowerCase()
  if (/software.?update|rapidsecurity|backgroundsecurity/.test(name)) return 'updates'
  if (/filevault|recovery|certificate|credential|security|privacy|passcode|password|firewall|\.tcc\.|smart.?card|gatekeeper|systempolicy|fdefilevault|fdesetup/.test(name)) return 'security'
  if (/wi-fi|wifi|vpn|ethernet|802\.1|dns|network|proxy|proxies|relay|cellular|apn|web.?content.?filter|airplay|airprint/.test(name)) return 'network'
  if (/account|caldav|carddav|exchange|mail|ldap|directory|single.?sign|extensiblesso|kerberos|sso|useridentity|identification/.test(name)) return 'accounts'
  if (/(?:^|[^a-z])apps?(?:[^a-z]|$)|application|safari|bookmark|web.?clip|media|content|education|classroom|associated.?domain/.test(name)) return 'apps'
  if (/dock|finder|desktop|wallpaper|screen|loginwindow|accessibility|universalaccess|notification|printing|printer|time.?zone|energy|menu|bluetooth|keyboard|trackpad|mouse|sound|time.?server|globalpreferences/.test(name)) return 'device'
  return 'management'
}

function textValues(value: unknown): string[] {
  if (typeof value === 'string') return [value]
  if (Array.isArray(value)) return value.flatMap(textValues)
  if (value && typeof value === 'object') return Object.values(value).flatMap(textValues)
  return []
}

export function buildPolicyGraph(policies: PolicySummary[], sources: GraphSource[] = []): PolicyGraphData {
  const policyIds = new Set(policies.map(policy => policy.payloadType))
  const aliases = new Map(policies.map(policy => [policy.payloadType, policy.payloadType]))
  for (const source of sources) {
    if (!policyIds.has(source.id)) continue
    for (const alias of [source.document.payload?.payloadtype, source.document.payload?.declarationtype]) {
      if (alias && !aliases.has(alias)) aliases.set(alias, source.id)
    }
  }
  const relationships = new Map<string, PolicyRelationship>()
  const statusPolicies = new Map<string, Set<string>>()
  const referencePatterns = [...aliases].filter(([alias]) => alias.startsWith('com.apple.') || alias === '.GlobalPreferences').map(([alias, id]) => ({
    id,
    alias,
    pattern: new RegExp(`(?<![A-Za-z0-9_.-])${alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![A-Za-z0-9_-]|\\.[A-Za-z0-9_-])`),
  }))

  const connect = (source: string, target: string, kind: RelationshipKind, evidence: string) => {
    if (source === target || !policyIds.has(source) || !policyIds.has(target)) return
    const id = `${kind}:${source}:${target}`
    const existing = relationships.get(id)
    if (existing) {
      if (!existing.evidence.includes(evidence)) existing.evidence.push(evidence)
    } else {
      relationships.set(id, { id, source, target, kind, evidence: [evidence] })
    }
  }

  for (const { id, document } of sources) {
    if (!policyIds.has(id)) continue
    const prose = [...textValues(document.description), ...textValues(document.payload?.content), ...textValues(document.notes)]
    const visit = (key: SourceKey, parent: string, ancestors: Set<SourceKey>) => {
      if (ancestors.has(key)) return
      const path = parent ? `${parent}.${key.key}` : key.key
      for (const asset of key.assettypes || []) connect(id, aliases.get(asset) || asset, 'asset', path)
      if (key.content) prose.push(key.content)
      const nextAncestors = new Set(ancestors)
      nextAncestors.add(key)
      for (const child of key.subkeys || []) visit(child, path, nextAncestors)
    }
    for (const key of document.payloadkeys || []) visit(key, '', new Set())
    const content = prose.join('\n')
    for (const reference of referencePatterns) {
      if (reference.pattern.test(content)) connect(id, reference.id, 'reference', reference.alias)
    }
    for (const related of document['related-status-items'] || []) {
      for (const status of related['status-items'] || []) {
        const members = statusPolicies.get(status) || new Set<string>()
        members.add(id)
        statusPolicies.set(status, members)
      }
    }
  }

  for (const [status, members] of statusPolicies) {
    const sorted = [...members].sort()
    sorted.forEach((source, index) => {
      for (const target of sorted.slice(index + 1)) connect(source, target, 'status', status)
    })
  }

  const edges = [...relationships.values()].sort((left, right) => left.id.localeCompare(right.id))
  const neighbors = new Map<string, Set<string>>()
  for (const edge of edges) {
    for (const [source, target] of [[edge.source, edge.target], [edge.target, edge.source]]) {
      const connected = neighbors.get(source) || new Set<string>()
      connected.add(target)
      neighbors.set(source, connected)
    }
  }

  return {
    policies: policies.map(policy => ({ ...policy, group: getGraphGroup(policy), connections: neighbors.get(policy.payloadType)?.size || 0 })),
    relationships: edges,
  }
}