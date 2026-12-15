export interface PolicySummary {
  title: string
  payloadType: string
  description: string
  supportedOS: string[]
  keyCount: number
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
    min: number
    max: number
  }
  supportedOS?: {
    [key: string]: any
  }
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
  }
  payloadkeys: PolicyKey[]
  isDeprecated?: boolean
  isNew?: boolean
  newOSInfo?: string
}
