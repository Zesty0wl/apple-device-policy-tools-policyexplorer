import { getCloudflareContext } from '@opennextjs/cloudflare'
import { DATA_VERSION, detailKey, MANIFEST_KEY, type BranchVersion, type Manifest, type StoredData } from '../data/store'
import { getAlternativeFileNames } from './policyMapping'
import type { CacheStatus, PolicyDefinition, PolicySummary } from './policyTypes'

// Reads what the hourly refresh stored in R2 (src/data/refresh.ts). Stored versions never change, so each one is
// parsed once per Worker instance. Only finished values are kept: a promise can't be shared between requests.

const MANIFEST_TTL = 30_000

let manifestMemo: { at: number; value: Manifest } | undefined
const memo = new Map<string, unknown>()

const bucket = async (): Promise<R2Bucket> => (await getCloudflareContext({ async: true })).env.DATA

const EMPTY: Manifest = { dataVersion: DATA_VERSION, lastUpdated: new Date(0).toISOString(), lastChecked: new Date(0).toISOString(), branches: [] }

async function getManifest(): Promise<Manifest> {
  if (manifestMemo && Date.now() - manifestMemo.at < MANIFEST_TTL) return manifestMemo.value
  const value = await (await (await bucket()).get(MANIFEST_KEY))?.json<Manifest>()
  if (!value) return EMPTY
  manifestMemo = { at: Date.now(), value }
  for (const key of memo.keys()) if (!value.branches.some(b => key.startsWith(b.prefix))) memo.delete(key)
  return value
}

async function load<K extends keyof StoredData>(version: BranchVersion, file: K): Promise<StoredData[K]> {
  const key = version.prefix + file
  const known = memo.get(key) as StoredData[K] | undefined
  if (known) return known
  const object = await (await bucket()).get(key)
  if (!object) throw new Error(`${key} is missing`)
  const value = await object.json<StoredData[K]>()
  memo.set(key, value)
  return value
}

/** One branch's data, fixed to the version that was current when it was opened. */
export interface BranchData {
  branch: string
  availableBranches: string[]
  /** False until the first refresh has run. */
  ready: boolean
  version: BranchVersion | undefined
  policies(): Promise<PolicySummary[]>
  /** The stored JSON text of every policy, for passing straight through. */
  policiesJson(): Promise<string>
  latestVersions(): Promise<{ [os: string]: string }>
  status(): Promise<CacheStatus>
  stats(): Promise<{ total: number; totalKeys: number; byOS: Record<string, number>; byCategory: Record<string, number>; lastUpdated: string; lastChecked: string }>
  graph(): Promise<StoredData['graph.json']>
  relationships(): Promise<StoredData['relationships.json']>
  detail(payloadType: string): Promise<PolicyDefinition | null>
}

/** Opens a branch, or `release` if there's no branch of that name. */
export async function openBranch(requested?: string | null): Promise<BranchData> {
  const manifest = await getManifest()
  const version = manifest.branches.find(b => b.name === requested) ?? manifest.branches.find(b => b.name === 'release')
  const availableBranches = manifest.branches.length ? manifest.branches.map(b => b.name) : ['release']
  const branch = version?.name ?? 'release'
  const index = () => version && load(version, 'index.json')

  return {
    branch,
    availableBranches,
    ready: !!version,
    version,
    policies: async () => (version ? load(version, 'policies.json') : []),
    policiesJson: async () => (version && (await (await (await bucket()).get(`${version.prefix}policies.json`))?.text())) || '[]',
    latestVersions: async () => (await index())?.latestVersions ?? {},
    graph: async () => (version ? load(version, 'graph.json') : { policies: [], relationships: [], sourceCount: 0 }),

    // Data stored before this file existed has none.
    relationships: async () => (version ? load(version, 'relationships.json').catch(() => []) : []),

    async status() {
      const data = await index()
      return {
        isReady: !!version,
        lastUpdated: manifest.lastUpdated,
        lastChecked: manifest.lastChecked,
        policyCount: data?.stats.total ?? 0,
        updateInProgress: false,
        version: manifest.dataVersion,
        currentBranch: branch,
        availableBranches,
        latestOSVersions: data?.latestVersions ?? {},
        allDiscoveredVersions: data?.allVersions ?? {},
      }
    },

    async stats() {
      const stats = (await index())?.stats ?? { total: 0, totalKeys: 0, byOS: {}, byCategory: {} }
      return { ...stats, lastUpdated: manifest.lastUpdated, lastChecked: manifest.lastChecked }
    },

    async detail(payloadType) {
      const data = await index()
      if (!version || !data) return null
      // A payload type usually matches its file name. Where it doesn't, try the other names it's known by.
      const file = getAlternativeFileNames(Object.hasOwn(data.aliases, payloadType) ? data.aliases[payloadType]! : payloadType)
        .filter(name => Object.hasOwn(data.files, name))
        .sort((a, b) => data.files[a]! - data.files[b]!)[0]
      if (!file) return null
      return (await (await (await bucket()).get(detailKey(version.prefix, file)))?.json<PolicyDefinition>()) ?? null
    },
  }
}

/** True if the branch exists, for callers that must not fall back to `release`. */
export async function hasBranch(name: string): Promise<boolean> {
  return (await getManifest()).branches.some(b => b.name === name)
}

