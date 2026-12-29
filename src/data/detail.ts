import { newIn } from '../lib/versions'
import type { PolicyDefinition, PolicyKey } from '../lib/policyTypes'

// Helper function to check if the entire payload is deprecated on any OS
function checkIfPayloadDeprecated(payloadSupportedOS?: { [key: string]: any }): boolean {
  if (!payloadSupportedOS) return false

  return Object.values(payloadSupportedOS).some(osInfo => {
    return osInfo &&
           typeof osInfo === 'object' &&
           osInfo.deprecated &&
           osInfo.deprecated !== 'n/a'
  })
}

// Helper function to process supportedOS to mark deprecated platforms
function processOSInfo(supportedOS?: { [key: string]: any }): { [key: string]: any } | undefined {
  if (!supportedOS) return undefined

  const processedOS: { [key: string]: any } = {}

  for (const [osName, osInfo] of Object.entries(supportedOS)) {
    if (osInfo && typeof osInfo === 'object') {
      processedOS[osName] = {
        ...osInfo,
        isDeprecated: !!osInfo.deprecated
      }
    } else {
      processedOS[osName] = osInfo
    }
  }

  return processedOS
}

// Helper function to recursively process policy keys and mark deprecated OS info
// Includes depth limit to prevent stack overflow from circular references
function processKeys(
  keys: PolicyKey[],
  isPayloadDeprecated: boolean = false,
  latestVersions?: { [key: string]: string },
  depth: number = 0,
  maxDepth: number = 50
): PolicyKey[] {
  // Some of Apple's definitions refer back to themselves, so stop at a fixed depth
  if (depth > maxDepth) {
    return keys.map(key => ({
      ...key,
      supportedOS: processOSInfo(key.supportedOS),
      isPayloadDeprecated: isPayloadDeprecated,
      subkeys: undefined // Stop processing deeper subkeys
    }))
  }

  return keys.map(key => {
    // Check if this key is new (introduced in the newest yearly release)
    const keyNewOSInfo = newIn(key.supportedOS, latestVersions)
    const keyIsNew = !!keyNewOSInfo

    const processedKey: PolicyKey = {
      ...key,
      supportedOS: processOSInfo(key.supportedOS),
      // If the entire payload is deprecated, mark all keys as deprecated too
      isPayloadDeprecated: isPayloadDeprecated,
      // Mark if key is new
      isNew: keyIsNew || undefined,
      newOSInfo: keyNewOSInfo || undefined
    }

    if (key.subkeys && key.subkeys.length > 0) {
      processedKey.subkeys = processKeys(key.subkeys, isPayloadDeprecated, latestVersions, depth + 1, maxDepth)
    }

    return processedKey
  })
}

/**
 * Marks what's new and deprecated in one definition. "New" means introduced in
 * the branch's own newest OS version, so each branch is enriched separately.
 * Returns null if the document isn't a usable policy definition.
 */
export function enrichPolicy(policyDef: PolicyDefinition, latestVersions: { [os: string]: string }): PolicyDefinition | null {
  if (!policyDef?.title || !policyDef.payload) return null

  const isDeprecated = checkIfPayloadDeprecated(policyDef.payload.supportedOS)
  return {
    ...policyDef,
    isDeprecated,
    isNew: !!newIn(policyDef.payload.supportedOS, latestVersions) || undefined,
    newOSInfo: newIn(policyDef.payload.supportedOS, latestVersions) || undefined,
    payload: {
      ...policyDef.payload,
      supportedOS: processOSInfo(policyDef.payload.supportedOS) || policyDef.payload.supportedOS,
    },
    payloadkeys: policyDef.payloadkeys && processKeys(policyDef.payloadkeys, isDeprecated, latestVersions),
  }
}

/** Puts the text of Apple's sample files into the record that lists them. */
export function addExamples(policy: PolicyDefinition, texts: Map<string, string>): PolicyDefinition {
  if (!Array.isArray(policy.examples)) return policy
  return {
    ...policy,
    examples: policy.examples.map(example => ({
      ...example,
      files: example.files?.map(f => (texts.has(f.file) ? { ...f, text: texts.get(f.file) } : f)),
    })),
  }
}
