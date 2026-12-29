export interface PolicySummary {
  title: string
  /** Unique name used in addresses. For declarations this is Apple's file name, e.g. passcode.settings. */
  payloadType: string
  /** What goes in the profile or declaration, e.g. com.apple.configuration.passcode.settings. Not always unique. */
  identifier?: string
  description: string
  supportedOS: string[]
  /** Settings at the top level only. */
  keyCount: number
  /** Every setting, including nested ones, as counted on the policy page. */
  settingCount?: number
  keys: Array<{
    key: string
    title: string
    content: string
    isNew?: boolean
    newOSInfo?: string
    // Raw per-OS version metadata, used by the version-aware reports so callers
    // can match an arbitrary OS version (not just the branch's latest).
    introduced?: { [os: string]: string }
    deprecated?: { [os: string]: string }
    removed?: { [os: string]: string }
  }>
  category: string
  lastModified?: string
  fileUrl?: string
  fileName?: string
  isDeprecated?: boolean
  deprecatedOSInfo?: string
  isNew?: boolean
  newOSInfo?: string
  // Raw per-OS version metadata for the payload itself (os -> version).
  payloadIntroduced?: { [os: string]: string }
  payloadDeprecated?: { [os: string]: string }
  payloadRemoved?: { [os: string]: string }
}

export interface CacheStatus {
  isReady: boolean;
  policyCount: number;
  currentBranch?: string;
  availableBranches?: string[];
  lastUpdated: string;
  lastChecked: string;
  updateInProgress: boolean;
  version: string;
  latestOSVersions?: { [os: string]: string };
  allDiscoveredVersions?: { [os: string]: string[] };
}

// The full record for one policy: Apple's definition plus new/deprecated flags.
export interface PolicyKey {
  key: string
  title?: string
  type: string
  presence: string
  default?: any
  content: string
  range?: {
    min?: number
    max?: number
  }
  supportedOS?: {
    [key: string]: any
  }
  rangelist?: unknown[]
  format?: string
  subtype?: string
  valuetype?: string
  repetition?: { min?: number; max?: number }
  combinetype?: string
  assettypes?: string[]
  'asset-content-types'?: string[]
  subkeytype?: string
  subkeys?: PolicyKey[]
  isPayloadDeprecated?: boolean
  payloadDeprecatedOSInfo?: string
  isNew?: boolean
  newOSInfo?: string
}

export interface PolicyDefinition {
  title: string
  description: string
  payload: {
    payloadtype?: string
    declarationtype?: string
    supportedOS: {
      [key: string]: any
    }
    content?: string
    apply?: string
  }
  notes?: Array<{ title?: string; content?: string }>
  examples?: Array<{ title?: string; files?: Array<{ file: string; description?: string; text?: string }> }>
  'related-status-items'?: Array<{ 'status-items'?: string[]; note?: string }>
  payloadkeys: PolicyKey[]
  isDeprecated?: boolean
  isNew?: boolean
  newOSInfo?: string
}
