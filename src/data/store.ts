import type { PolicyDefinition, PolicySummary } from '../lib/policyTypes'
import type { PolicyGraphData } from '../lib/policyGraph'

// Layout of the R2 bucket:
//
//   manifest.json                       which version of each branch is current
//   data/<version>/index.json           counts, OS versions and file names
//   data/<version>/policies.json        every policy summary
//   data/<version>/graph.json           policies and the links between them, for /api/policy-graph
//   data/<version>/relationships.json   the links alone
//   data/<version>/detail/<file>.json   the full record for one policy
//
// A version is never changed once written, and the manifest is written last, so readers always see a whole update.

/** Bump to rebuild everything after changing what's stored. */
export const DATA_VERSION = '2.1.0'
export const MANIFEST_KEY = 'manifest.json'

export interface BranchVersion {
  name: string
  sha: string
  commitDate: string | null
  /** R2 key prefix, ending in a slash. */
  prefix: string
}

export interface Manifest {
  dataVersion: string
  lastUpdated: string
  lastChecked: string
  branches: BranchVersion[]
}

export interface PolicyStats {
  total: number
  totalKeys: number
  byOS: Record<string, number>
  byCategory: Record<string, number>
}

export interface BranchIndex {
  stats: PolicyStats
  latestVersions: { [os: string]: string }
  allVersions: { [os: string]: string[] }
  /** Definition file name (without .yaml) -> position of its directory in POLICY_DIRECTORIES. */
  files: Record<string, number>
  /** Payload or declaration type -> file name, where they differ. */
  aliases: Record<string, string>
}

export interface StoredData {
  'index.json': BranchIndex
  'policies.json': PolicySummary[]
  'graph.json': PolicyGraphData & { sourceCount: number }
  'relationships.json': PolicyGraphData['relationships']
}

export const detailKey = (prefix: string, file: string): string => `${prefix}detail/${file}.json`
export type StoredDetail = PolicyDefinition
