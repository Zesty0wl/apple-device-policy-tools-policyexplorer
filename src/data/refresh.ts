import { buildPolicyGraph, type GraphSource } from '../lib/policyGraph'
import { addExamples, enrichPolicy } from './detail'
import { downloadCommit, listBranches, type Branch } from './github'
import { isExampleFile, parseBranch, POLICY_DIRECTORIES, type ParsedBranch } from './parse'
import { DATA_VERSION, detailKey, MANIFEST_KEY, type BranchIndex, type BranchVersion, type Manifest, type PolicyStats } from './store'

export interface RefreshResult {
  updated: Array<{ branch: string; sha: string; policies: number; skipped: string[] }>
  unchanged: string[]
  /** Branches that kept their previous data because the new data couldn't be used. */
  failed: Array<{ branch: string; error: string }>
  removed: string[]
}

export interface Source {
  listBranches: typeof listBranches
  downloadCommit: typeof downloadCommit
}

const MAX_EXAMPLE = 40_000 // characters
const STALE_AFTER = 60 * 60 * 1000

async function put(bucket: R2Bucket, key: string, value: unknown): Promise<void> {
  await bucket.put(key, JSON.stringify(value), { httpMetadata: { contentType: 'application/json' } })
}

function countPolicies(parsed: ParsedBranch): PolicyStats {
  const stats: PolicyStats = { total: parsed.policies.length, totalKeys: 0, byOS: {}, byCategory: {} }
  for (const policy of parsed.policies) {
    stats.totalKeys += policy.keyCount
    stats.byCategory[policy.category] = (stats.byCategory[policy.category] || 0) + 1
    for (const os of policy.supportedOS) stats.byOS[os] = (stats.byOS[os] || 0) + 1
  }
  return stats
}

async function buildBranch(bucket: R2Bucket, branch: Branch, previous: BranchVersion | undefined, source: Source) {
  const { files, commitDate } = await source.downloadCommit(branch.sha)
  const parsed = parseBranch(files, branch.name, branch.sha)

  // Apple moving or renaming its folders would look like a mostly empty update. Keep what we have instead.
  const before = previous && (await (await bucket.get(`${previous.prefix}index.json`))?.json<BranchIndex>())?.stats.total
  if (parsed.policies.length === 0 || (before && parsed.policies.length < before / 2)) {
    throw new Error(`Only ${parsed.policies.length} policies found${before ? `, there were ${before}` : ''}`)
  }

  const prefix = `data/${crypto.randomUUID()}/`
  const index: BranchIndex = {
    stats: countPolicies(parsed),
    latestVersions: parsed.latestVersions,
    allVersions: parsed.allVersions,
    files: {},
    aliases: {},
  }
  const examples = new Map(files.filter(f => isExampleFile(f.path) && f.text.length <= MAX_EXAMPLE).map(f => [f.path, f.text]))
  const details: Array<[string, unknown]> = []
  for (const { directory, fileName, payloadType, document } of parsed.documents) {
    const file = fileName.replace('.yaml', '')
    if (payloadType && payloadType !== file) index.aliases[payloadType] = file
    const declarationType = document.payload?.declarationtype
    if (declarationType && declarationType !== file) index.aliases[declarationType] = file
    if (file in index.files) continue
    const detail = enrichPolicy(document, parsed.latestVersions)
    if (!detail) continue
    index.files[file] = POLICY_DIRECTORIES.findIndex(d => d.path === directory)
    details.push([detailKey(prefix, file), addExamples(detail, examples)])
  }

  const byType = new Map(parsed.documents.map(d => [d.payloadType, d.document]))
  const sources = parsed.policies.map(p => ({ id: p.payloadType, document: byType.get(p.payloadType) as GraphSource['document'] }))
  for (let i = 0; i < details.length; i += 6) {
    await Promise.all(details.slice(i, i + 6).map(([key, value]) => put(bucket, key, value)))
  }
  await put(bucket, `${prefix}policies.json`, parsed.policies)
  const graph = buildPolicyGraph(parsed.policies, sources)
  await put(bucket, `${prefix}graph.json`, { ...graph, sourceCount: sources.length })
  await put(bucket, `${prefix}relationships.json`, graph.relationships)
  await put(bucket, `${prefix}index.json`, index)

  const version: BranchVersion = { name: branch.name, sha: branch.sha, commitDate, prefix }
  return { version, policies: parsed.policies.length, skipped: parsed.skipped }
}

/** Deletes versions that neither the old nor the new manifest uses, once they're old enough not to be mid-write. */
async function removeOldVersions(bucket: R2Bucket, inUse: Set<string>): Promise<void> {
  let cursor: string | undefined
  do {
    const page = await bucket.list({ prefix: 'data/', cursor })
    const old = page.objects
      .filter(o => !inUse.has(o.key.split('/').slice(0, 2).join('/') + '/') && Date.now() - o.uploaded.getTime() > STALE_AFTER)
      .map(o => o.key)
    if (old.length) await bucket.delete(old)
    cursor = page.truncated ? page.cursor : undefined
  } while (cursor)
}

/**
 * Brings the stored data up to date with Apple's repository. A branch that
 * can't be read keeps its previous data and is tried again next time.
 */
export async function refresh(bucket: R2Bucket, { force = false, source = { listBranches, downloadCommit } as Source } = {}): Promise<RefreshResult> {
  const current = await (await bucket.get(MANIFEST_KEY))?.json<Manifest>()
  const branches = await source.listBranches()
  if (!branches.some(b => b.name === 'release')) throw new Error("Apple's repository has no release branch")

  const result: RefreshResult = { updated: [], unchanged: [], failed: [], removed: [] }
  const versions: BranchVersion[] = []
  for (const branch of branches) {
    const previous = current?.branches.find(b => b.name === branch.name)
    if (previous && !force && previous.sha === branch.sha && current?.dataVersion === DATA_VERSION) {
      versions.push(previous)
      result.unchanged.push(branch.name)
      continue
    }
    try {
      const { version, policies, skipped } = await buildBranch(bucket, branch, previous, source)
      versions.push(version)
      result.updated.push({ branch: branch.name, sha: branch.sha, policies, skipped })
    } catch (e) {
      if (previous) versions.push(previous)
      result.failed.push({ branch: branch.name, error: e instanceof Error ? e.message : String(e) })
    }
  }
  result.removed = (current?.branches ?? []).filter(b => !branches.some(x => x.name === b.name)).map(b => b.name)
  if (!versions.some(v => v.name === 'release')) throw new Error(`No data for the release branch: ${result.failed.map(f => f.error).join('; ')}`)

  const now = new Date().toISOString()
  const manifest: Manifest = {
    // Keep the old version number while any branch still has old data, so the next run rebuilds it.
    dataVersion: result.failed.length && current ? current.dataVersion : DATA_VERSION,
    lastUpdated: result.updated.length || result.removed.length || !current ? now : current.lastUpdated,
    lastChecked: now,
    branches: versions,
  }
  await put(bucket, MANIFEST_KEY, manifest)
  await removeOldVersions(bucket, new Set([...(current?.branches ?? []), ...versions].map(v => v.prefix)))
  return result
}
