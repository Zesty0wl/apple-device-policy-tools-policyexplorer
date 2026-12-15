import * as yaml from 'js-yaml'
import type { PolicySummary } from '../lib/policyTypes'
import { compareVersions } from '../lib/versions'

export type OSVersions = { [os: string]: string }

export interface VersionData {
  latestVersions: OSVersions
  allVersions: { [os: string]: string[] }
}

export interface SourceFile {
  /** Path within Apple's repository, e.g. mdm/profiles/com.apple.dock.yaml */
  path: string
  text: string
}

export interface ParsedBranch extends VersionData {
  policies: PolicySummary[]
  /** Every definition that parsed, with the file it came from. */
  documents: Array<{ directory: string; fileName: string; payloadType: string | null; document: any }>
  /** Files that couldn't be read. */
  skipped: string[]
}

// In the order the definitions are listed and looked up.
export const POLICY_DIRECTORIES = [
  { path: 'mdm/profiles', category: 'Configuration Profile' },
  { path: 'declarative/declarations/configurations', category: 'Declarative Configuration' },
  { path: 'declarative/declarations/activations', category: 'Declarative Activation' },
  { path: 'declarative/declarations/assets', category: 'Declarative Asset' },
  { path: 'declarative/declarations/management', category: 'Declarative Management' },
]

/** True for the definition files the explorer uses. */
export function isPolicyFile(path: string): boolean {
  const slash = path.lastIndexOf('/')
  return path.endsWith('.yaml') && POLICY_DIRECTORIES.some(d => d.path === path.slice(0, slash))
}

/** Turns one branch's definition files into policy summaries. */
export function parseBranch(files: SourceFile[], branch: string, sha: string): ParsedBranch {
  const found: VersionData = { latestVersions: {}, allVersions: {} }
  const raw: Array<{ policyDef: any; fileName: string; category: string; directory: string }> = []
  const documents: ParsedBranch['documents'] = []
  const skipped: string[] = []

  // Pass 1: read everything, and find the newest OS version anywhere on the branch.
  for (const { path: directory, category } of POLICY_DIRECTORIES) {
    const inDirectory = files
      .filter(f => f.path.slice(0, f.path.lastIndexOf('/')) === directory)
      .sort((a, b) => (a.path < b.path ? -1 : 1))
    for (const file of inDirectory) {
      const fileName = file.path.slice(directory.length + 1)
      let policyDef: any
      try {
        policyDef = yaml.load(file.text)
      } catch {
        skipped.push(file.path)
        continue
      }
      if (!policyDef || !policyDef.title) {
        skipped.push(file.path)
        continue
      }
      try {
        collectVersions(policyDef.payload?.supportedOS, found)
        collectKeyVersions(policyDef.payloadkeys, found)
      } catch {
        skipped.push(file.path)
        continue
      }
      raw.push({ policyDef, fileName, category, directory })
    }
  }

  // Pass 2: build the summaries, marking what's new in those versions.
  const policies = new Map<string, PolicySummary>()
  for (const { policyDef, fileName, category, directory } of raw) {
    const policy = parsePolicyDefinition(policyDef, fileName, category, found.latestVersions)
    documents.push({ directory, fileName, payloadType: policy?.payloadType ?? null, document: policyDef })
    if (!policy) continue
    policy.fileUrl = `https://github.com/apple/device-management/blob/${branch}/${directory}/${fileName}`
    policy.lastModified = sha
    policies.set(policy.payloadType, policy)
  }

  return {
    policies: [...policies.values()].sort((a, b) => a.title.localeCompare(b.title)),
    documents,
    skipped,
    latestVersions: found.latestVersions,
    allVersions: Object.fromEntries(Object.entries(found.allVersions).map(([os, v]) => [os, v.sort((a, b) => compareVersions(b, a))])),
  }
}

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

// Helper function to extract deprecated OS info
function getDeprecatedOSInfo(payloadSupportedOS?: { [key: string]: any }): string {
  if (!payloadSupportedOS) return ''

  const deprecatedInfo = Object.entries(payloadSupportedOS)
    .filter(([os, osInfo]: [string, any]) => {
      return osInfo &&
             typeof osInfo === 'object' &&
             osInfo.deprecated &&
             osInfo.deprecated !== 'n/a'
    })
    .map(([os, osInfo]: [string, any]) => `${os} ${osInfo.deprecated}`)

  return deprecatedInfo.join(', ')
}

// Build a compact { os -> introduced version } map from a supportedOS object,
// skipping platforms that are unsupported ('n/a') or have no introduced value.
// Returns undefined when nothing applies so it isn't stored.
function extractIntroducedMap(supportedOS?: { [key: string]: any }): { [os: string]: string } | undefined {
  if (!supportedOS) return undefined
  const map: { [os: string]: string } = {}
  for (const [os, osInfo] of Object.entries(supportedOS)) {
    if (!['iOS', 'macOS', 'tvOS', 'watchOS', 'visionOS'].includes(os)) continue
    if (!osInfo || typeof osInfo !== 'object') continue
    const introduced = (osInfo as any).introduced
    if (!introduced || introduced === 'n/a') continue
    map[os] = String(introduced)
  }
  return Object.keys(map).length > 0 ? map : undefined
}

// Build a compact { os -> deprecated version } map from a supportedOS object.
// Returns undefined when nothing applies so it isn't stored.
function extractDeprecatedMap(supportedOS?: { [key: string]: any }): { [os: string]: string } | undefined {
  if (!supportedOS) return undefined
  const map: { [os: string]: string } = {}
  for (const [os, osInfo] of Object.entries(supportedOS)) {
    if (!['iOS', 'macOS', 'tvOS', 'watchOS', 'visionOS'].includes(os)) continue
    if (!osInfo || typeof osInfo !== 'object') continue
    const deprecated = (osInfo as any).deprecated
    if (!deprecated || deprecated === 'n/a') continue
    map[os] = String(deprecated)
  }
  return Object.keys(map).length > 0 ? map : undefined
}

// Helper function to check if the payload was introduced in the latest OS version(s)
function checkIfPayloadNew(payloadSupportedOS: { [key: string]: any } | undefined, latestVersions: OSVersions): boolean {
  if (!payloadSupportedOS) return false

  return Object.entries(payloadSupportedOS).some(([os, osInfo]: [string, any]) => {
    if (!osInfo || typeof osInfo !== 'object') return false
    if (!osInfo.introduced || osInfo.introduced === 'n/a') return false

    const latestVersion = latestVersions[os]
    if (!latestVersion) return false

    return compareVersions(osInfo.introduced, latestVersion) === 0
  })
}

// Helper function to get "new in" OS info
function getNewOSInfo(payloadSupportedOS: { [key: string]: any } | undefined, latestVersions: OSVersions): string {
  if (!payloadSupportedOS) return ''

  const newInfo = Object.entries(payloadSupportedOS)
    .filter(([os, osInfo]: [string, any]) => {
      if (!osInfo || typeof osInfo !== 'object') return false
      if (!osInfo.introduced || osInfo.introduced === 'n/a') return false

      const latestVersion = latestVersions[os]
      if (!latestVersion) return false

      return compareVersions(osInfo.introduced, latestVersion) === 0
    })
    .map(([os, osInfo]: [string, any]) => `${os} ${osInfo.introduced}`)

  return newInfo.join(', ')
}

// Records every OS version mentioned in a supportedOS object
function collectVersions(supportedOS: { [key: string]: any } | undefined, found: VersionData): void {
  if (!supportedOS) return

  for (const [os, osInfo] of Object.entries(supportedOS)) {
    if (!['iOS', 'macOS', 'tvOS', 'watchOS', 'visionOS'].includes(os)) continue
    if (!osInfo || typeof osInfo !== 'object') continue

    const introduced = osInfo.introduced
    if (!introduced || introduced === 'n/a') continue

    const versions = found.allVersions[os] ??= []
    if (!versions.includes(introduced)) versions.push(introduced)

    if (!found.latestVersions[os] || compareVersions(introduced, found.latestVersions[os]) > 0) {
      found.latestVersions[os] = introduced
    }
  }
}

// Same, for payload keys and their subkeys. Apple's definitions can refer back to
// themselves, so keys already on the current path are skipped.
function collectKeyVersions(keys: any[], found: VersionData, depth = 0, path: Set<string> = new Set()): void {
  if (!Array.isArray(keys) || depth > 20) return

  for (const key of keys) {
    if (!key) continue
    const keyId = key.key || key.name || JSON.stringify(key).slice(0, 50)
    if (path.has(keyId)) continue

    collectVersions(key.supportedOS, found)
    if (Array.isArray(key.subkeys)) collectKeyVersions(key.subkeys, found, depth + 1, new Set(path).add(keyId))
  }
}

function parsePolicyDefinition(policyDef: any, fileName: string, category: string, latestVersions: OSVersions): PolicySummary | null {
  try {
    // Handle different policy structures
    let payloadType = ''
    let supportedOS: string[] = []
    let payloadKeys: any[] = []

    if (policyDef.payload && policyDef.payload.payloadtype) {
      // Traditional MDM profile
      payloadType = policyDef.payload.payloadtype

      // Special handling for policies that share the same payloadtype
      // (e.g., MCX variants, extensiblesso/extensiblesso(kerberos))
      // Use the filename to distinguish between different variants
      const baseFileName = fileName.replace('.yaml', '')
      if (baseFileName !== payloadType && fileName.includes('(')) {
        payloadType = baseFileName
      }

      // Only include OS that are actually supported (not 'n/a')
      supportedOS = Object.entries(policyDef.payload.supportedOS || {})
        .filter(([os, config]: [string, any]) => {
          if (os === 'ANY') return false
          if (!['iOS', 'macOS', 'tvOS', 'watchOS', 'visionOS'].includes(os)) return false

          // Check if the OS is actually supported (not 'n/a')
          if (config && typeof config === 'object') {
            return config.introduced !== 'n/a' && config.introduced !== null
          }
          return true
        })
        .map(([os]) => os)

      payloadKeys = policyDef.payloadkeys || []
    } else {
      // Declarative policy or other structure
      payloadType = fileName.replace('.yaml', '')

      // Try to extract supported OS from various possible locations
      if (policyDef.supportedOS) {
        supportedOS = Object.entries(policyDef.supportedOS)
          .filter(([os, config]: [string, any]) => {
            if (!['iOS', 'macOS', 'tvOS', 'watchOS', 'visionOS'].includes(os)) return false

            // Check if the OS is actually supported (not 'n/a')
            if (config && typeof config === 'object') {
              return config.introduced !== 'n/a' && config.introduced !== null
            }
            return true
          })
          .map(([os]) => os)
      } else if (policyDef.platforms) {
        supportedOS = Object.keys(policyDef.platforms)
          .filter(os => ['iOS', 'macOS', 'tvOS', 'watchOS', 'visionOS'].includes(os))
      } else {
        // Default to common platforms for declarative policies
        supportedOS = ['iOS', 'macOS']
      }

      // Try to extract keys from various possible locations
      payloadKeys = policyDef.payloadkeys || policyDef.properties || policyDef.keys || []
    }

    // Check if the entire payload is deprecated
    let isDeprecated = false
    let deprecatedOSInfo = ''

    if (policyDef.payload && policyDef.payload.supportedOS) {
      isDeprecated = checkIfPayloadDeprecated(policyDef.payload.supportedOS)
      deprecatedOSInfo = getDeprecatedOSInfo(policyDef.payload.supportedOS)
    }

    // Check if the payload was introduced in the latest OS version(s)
    let isNew = false
    let newOSInfo = ''

    const payloadSupportedOS = policyDef.payload?.supportedOS || policyDef.supportedOS
    if (payloadSupportedOS) {
      isNew = checkIfPayloadNew(payloadSupportedOS, latestVersions)
      newOSInfo = getNewOSInfo(payloadSupportedOS, latestVersions)
    }

    // Structured per-OS version maps for the payload, consumed by the
    // version-aware "new"/"deprecated" reports.
    const payloadIntroduced = extractIntroducedMap(payloadSupportedOS)
    const payloadDeprecated = extractDeprecatedMap(payloadSupportedOS)

    return {
      title: policyDef.title,
      payloadType: payloadType,
      description: policyDef.description || '',
      supportedOS,
      keyCount: Array.isArray(payloadKeys) ? payloadKeys.length : 0,
      keys: extractAllKeys(payloadKeys, latestVersions),
      category: category,
      isDeprecated: isDeprecated,
      deprecatedOSInfo: deprecatedOSInfo,
      isNew: isNew,
      newOSInfo: newOSInfo,
      payloadIntroduced: payloadIntroduced,
      payloadDeprecated: payloadDeprecated,
      fileName: fileName
    }
  } catch (error) {
    return null
  }
}

function extractAllKeys(keys: any[], latestVersions: OSVersions, prefix = '', depth = 0, visited = new Set()): PolicySummary['keys'] {
  const result: PolicySummary['keys'] = []

  // Prevent infinite recursion
  if (!Array.isArray(keys) || depth > 10) return result

  for (const key of keys) {
    if (!key) continue

    // Create a unique identifier for this key to prevent circular references
    const keyId = JSON.stringify({ key: key.key, title: key.title, prefix })
    if (visited.has(keyId)) continue
    visited.add(keyId)

    // Add the current key
    const keyName = key.key || key.name || key.property || ''
    const fullKeyName = prefix ? `${prefix}.${keyName}` : keyName

    if (keyName) {
      // Check if this key is new (introduced in latest OS version)
      let keyIsNew = false
      let keyNewOSInfo = ''

      if (key.supportedOS) {
        keyIsNew = checkIfPayloadNew(key.supportedOS, latestVersions)
        keyNewOSInfo = getNewOSInfo(key.supportedOS, latestVersions)
      }

      result.push({
        key: fullKeyName,
        title: key.title || key.name || key.property || keyName,
        content: key.content || key.description || '',
        isNew: keyIsNew,
        newOSInfo: keyNewOSInfo,
        introduced: extractIntroducedMap(key.supportedOS),
        deprecated: extractDeprecatedMap(key.supportedOS)
      })
    }

    // Recursively process subkeys if they exist
    if (key.subkeys && Array.isArray(key.subkeys) && depth < 5) {
      const subKeys = extractAllKeys(key.subkeys, latestVersions, fullKeyName, depth + 1, visited)
      result.push(...subKeys)
    }
  }

  return result
}
