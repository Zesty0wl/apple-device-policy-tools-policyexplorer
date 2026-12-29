import type { PolicyRelationship } from './policyGraph'
import type { PolicySummary } from './policyTypes'
import { ETHERNET } from './recipes'
import { displayTitle } from './utils'

export interface RelatedPolicy {
  id: string
  title: string
  identifier: string
  deprecated: boolean
  /** Settings that link the two. They belong to the policy being viewed for `uses`, and to this one for `usedBy`. */
  settings: string[]
}
export interface Related { together: RelatedPolicy[]; uses: RelatedPolicy[]; mentions: RelatedPolicy[]; usedBy: RelatedPolicy[]; mentionedBy: RelatedPolicy[] }

// Settings such as PayloadCertificateUUID point to another payload in the profile. Apple's files only say so in prose.
// One that proves who the device is needs a payload with a private key. One that decides who to trust doesn't.
const IDENTITIES = ['com.apple.security.pkcs12', 'com.apple.security.acme', 'com.apple.security.scep', 'com.apple.ADCertificate.managed']
const AUTHORITIES = ['com.apple.security.root', 'com.apple.security.pem', 'com.apple.security.pkcs1']
const POINTS_TO_CERTIFICATE = /certificate(anchor)?uuids?$/i
const TRUST = /anchor|pinning|issuer|cacertificate/i

// Two that aren't identities: they encrypt FileVault's recovery key.
const RECOVERY_KEY: Record<string, { setting: string; targets: string[] }> = {
  'com.apple.MCX.FileVault2': { setting: 'PayloadCertificateUUID', targets: AUTHORITIES },
  'com.apple.security.FDERecoveryKeyEscrow': { setting: 'EncryptCertPayloadUUID', targets: ['com.apple.security.pkcs1'] },
}

function certificateLinks(policies: PolicySummary[]): PolicyRelationship[] {
  return policies.flatMap(p => {
    const link = (targets: string[], evidence: string[]): PolicyRelationship[] =>
      targets.map(target => ({ id: `certificate:${p.payloadType}:${target}`, source: p.payloadType, target, kind: 'asset', evidence }))
    const recovery = RECOVERY_KEY[p.payloadType]
    if (recovery) return link(recovery.targets, [recovery.setting])
    // Apple lists no settings for these, but they take the same certificates as Wi-Fi.
    if (ETHERNET[p.payloadType]) return [...link(IDENTITIES, ['PayloadCertificateUUID']), ...link(AUTHORITIES, ['EAPClientConfiguration.PayloadCertificateAnchorUUID'])]
    const settings = p.keys.map(k => k.key).filter(k => POINTS_TO_CERTIFICATE.test(k))
    const [trust, identity] = [settings.filter(k => TRUST.test(k)), settings.filter(k => !TRUST.test(k))]
    return [...(identity.length ? link(IDENTITIES, identity) : []), ...(trust.length ? link(AUTHORITIES, trust) : [])]
  })
}

// Often needed together, though Apple's files don't link them.
const TOGETHER: Array<[string, string]> = [
  ['com.apple.system-extension-policy', 'com.apple.TCC.configuration-profile-policy'],
  ['com.apple.MCX.FileVault2', 'com.apple.security.FDERecoveryKeyEscrow'],
]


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
  const together = TOGETHER.filter(pair => pair.includes(id)).map((pair): PolicyRelationship => {
    const other = pair.find(p => p !== id)!
    return { id: other, source: id, target: other, kind: 'status', evidence: [] }
  })
  relationships = [...relationships.filter(r => r.kind !== 'status'), ...certificateLinks(policies), ...together]
  return {
    together: pick('status', 'source', 'target'),
    uses: pick('asset', 'source', 'target'),
    usedBy: pick('asset', 'target', 'source'),
    mentions: pick('reference', 'source', 'target'),
    mentionedBy: pick('reference', 'target', 'source'),
  }
}
