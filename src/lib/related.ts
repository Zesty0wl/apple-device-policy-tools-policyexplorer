import type { PolicyRelationship } from './policyGraph'
import type { PolicySummary } from './policyTypes'
import { displayTitle } from './utils'

export interface RelatedPolicy {
  id: string
  title: string
  identifier: string
  deprecated: boolean
  /** Settings that link the two. They belong to the policy being viewed for `uses`, and to this one for `usedBy`. */
  settings: string[]
}
export interface Related { uses: RelatedPolicy[]; mentions: RelatedPolicy[]; usedBy: RelatedPolicy[]; mentionedBy: RelatedPolicy[] }

// Payloads that hold a certificate or get one. Settings such as PayloadCertificateUUID point to one of them.
const CERTIFICATES = ['com.apple.security.pkcs12', 'com.apple.security.acme', 'com.apple.security.scep', 'com.apple.ADCertificate.managed', 'com.apple.security.pkcs1', 'com.apple.security.root', 'com.apple.security.pem']
const POINTS_TO_CERTIFICATE = /certificate(anchor)?uuids?$/i

/** Policies that Apple's definitions link to or from one policy. Each appears once, under its strongest link. */
export function relatedPolicies(id: string, relationships: PolicyRelationship[], policies: PolicySummary[]): Related {
  const byId = new Map(policies.map(p => [p.payloadType, p]))
  const seen = new Set<string>([id])
  const pick = (kind: PolicyRelationship['kind'], from: 'source' | 'target', to: 'source' | 'target') =>
    relationships.flatMap((r): RelatedPolicy[] => {
      const other = byId.get(r[to])
      if (r.kind !== kind || r[from] !== id || !other || seen.has(r[to])) return []
      seen.add(r[to])
      return [{ id: r[to], title: displayTitle(other.title), identifier: other.identifier ?? r[to], deprecated: !!other.isDeprecated, settings: kind === 'asset' ? r.evidence : [] }]
    }).sort((a, b) => a.title.localeCompare(b.title))
  const certificateKeys = byId.get(id)?.keys.map(k => k.key).filter(k => POINTS_TO_CERTIFICATE.test(k)) ?? []
  const certificates = certificateKeys.length ? CERTIFICATES.flatMap((c): PolicyRelationship[] => [{ id: c, source: id, target: c, kind: 'asset', evidence: certificateKeys }]) : []
  relationships = [...relationships, ...certificates]
  return {
    uses: pick('asset', 'source', 'target'),
    usedBy: pick('asset', 'target', 'source'),
    mentions: pick('reference', 'source', 'target'),
    mentionedBy: pick('reference', 'target', 'source'),
  }
}
