import { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft, ExternalLink, Search } from 'lucide-react'
import { OS_ICONS, OS_COLORS } from '@/lib/utils'
import { hasBranch, openBranch } from '@/lib/policyData'
import type { PolicyKey, PolicyDefinition } from '@/lib/policyTypes'
import { siteUrl } from '@/lib/site'

export const dynamic = 'force-dynamic'

interface PolicyDetailProps {
  searchParams: Promise<{
    type?: string
    branch?: string
    search?: string
    os?: string
    category?: string
    status?: string
    view?: string
  }>
}

// A branch that doesn't exist has no policies; it must not quietly show another branch's.
async function getPolicyDetail(payloadType: string, branch: string): Promise<PolicyDefinition | null> {
  return (await hasBranch(branch)) ? (await openBranch(branch)).detail(payloadType) : null
}

// Monochrome by design — data types are quiet metadata, not status. Colour in
// the detail view is reserved for New / Deprecated.
const TYPE_COLORS = {
  '<boolean>': 'bg-slate-100 text-slate-700',
  '<integer>': 'bg-slate-100 text-slate-700',
  '<string>': 'bg-slate-100 text-slate-700',
  '<dictionary>': 'bg-slate-100 text-slate-700',
  '<array>': 'bg-slate-100 text-slate-700'
}

// Helper function to check if any OS is deprecated for a key
function hasDeprecatedOS(supportedOS?: { [key: string]: any }): boolean {
  if (!supportedOS) return false
  
  return Object.values(supportedOS).some(osInfo => {
    return osInfo && 
           typeof osInfo === 'object' && 
           osInfo.deprecated && 
           osInfo.deprecated !== 'n/a'
  })
}

// Helper function to get deprecated OS list
function getDeprecatedOSList(supportedOS?: { [key: string]: any }): string[] {
  if (!supportedOS) return []
  
  return Object.entries(supportedOS)
    .filter(([, osInfo]) => 
      osInfo && 
      typeof osInfo === 'object' && 
      osInfo.deprecated && 
      osInfo.deprecated !== 'n/a'
    )
    .map(([osName]) => osName)
}

// Helper function to get deprecated OS info with versions
function getDeprecatedOSInfo(supportedOS?: { [key: string]: any }): string {
  if (!supportedOS) return ''
  
  const deprecatedInfo = Object.entries(supportedOS)
    .filter(([, osInfo]) => 
      osInfo && 
      typeof osInfo === 'object' && 
      osInfo.deprecated && 
      osInfo.deprecated !== 'n/a'
    )
    .map(([osName, osInfo]) => `${osName} ${(osInfo as any).deprecated}`)
  
  return deprecatedInfo.join(', ')
}

// Helper function to check if any OS has the key introduced in the latest version
// This requires latestVersions to be passed from the server
function hasNewOS(supportedOS?: { [key: string]: any }, latestVersions?: { [key: string]: string }): boolean {
  if (!supportedOS || !latestVersions) return false
  
  return Object.entries(supportedOS).some(([os, osInfo]) => {
    if (!osInfo || typeof osInfo !== 'object') return false
    if (!osInfo.introduced || osInfo.introduced === 'n/a') return false
    
    const latestVersion = latestVersions[os]
    if (!latestVersion) return false
    
    return osInfo.introduced === latestVersion
  })
}

// Helper function to get "new in" OS info with versions
function getNewOSInfo(supportedOS?: { [key: string]: any }, latestVersions?: { [key: string]: string }): string {
  if (!supportedOS || !latestVersions) return ''
  
  const newInfo = Object.entries(supportedOS)
    .filter(([os, osInfo]) => {
      if (!osInfo || typeof osInfo !== 'object') return false
      if (!osInfo.introduced || osInfo.introduced === 'n/a') return false
      
      const latestVersion = latestVersions[os]
      if (!latestVersion) return false
      
      return osInfo.introduced === latestVersion
    })
    .map(([osName, osInfo]) => `${osName} ${(osInfo as any).introduced}`)
  
  return newInfo.join(', ')
}

function getAppleDocsUrl(title: string): string {
  const slug = title.toLowerCase().replace(/[^a-z0-9]/g, '')
  return `https://developer.apple.com/documentation/devicemanagement/${slug}`
}

function getGitHubYamlUrl(payloadType: string, branch: string, policy?: PolicyDefinition | null): string {
  let directory = 'mdm/profiles'
  
  // Check if this is a DDM payload by looking at declarationtype
  const declarationType = policy?.payload?.declarationtype
  
  if (declarationType) {
    // DDM payload - determine the correct directory based on declaration type
    if (declarationType.includes('.configuration.')) {
      directory = 'declarative/declarations/configurations'
    } else if (declarationType.includes('.activation.')) {
      directory = 'declarative/declarations/activations'
    } else if (declarationType.includes('.asset.')) {
      directory = 'declarative/declarations/assets'
    } else if (declarationType.includes('.management.')) {
      directory = 'declarative/declarations/management'
    }
  }
  
  return `https://github.com/apple/device-management/blob/${branch}/${directory}/${payloadType}.yaml`
}

function formatType(type: string): string {
  return type.replace(/[<>]/g, '')
}

function getSupportedOSForKey(key: PolicyKey, policy: PolicyDefinition) {
  if (key.supportedOS && Object.keys(key.supportedOS).length > 0) {
    return Object.entries(key.supportedOS)
      .filter(([os, details]) => {
        if (!['iOS', 'macOS', 'tvOS', 'watchOS', 'visionOS'].includes(os)) {
          return false
        }
        
        const osDetails = details as any
        const hasIntroduced = osDetails?.introduced && osDetails.introduced !== 'n/a'
        const hasDeprecated = osDetails?.deprecated
        return hasIntroduced || hasDeprecated
      })
      .map(([os, details]) => ({
        name: os,
        introduced: (details as any)?.introduced && (details as any)?.introduced !== 'n/a' ? (details as any)?.introduced : null,
        allowManualInstall: (details as any)?.allowmanualinstall !== false,
        isDeprecated: (details as any)?.isDeprecated || (details as any)?.deprecated,
        deprecatedVersion: (details as any)?.deprecated
      }))
  }
  
  const supportedPlatforms = Object.entries(policy?.payload.supportedOS || {})
    .filter(([os, details]) => {
      if (!['iOS', 'macOS', 'tvOS', 'watchOS', 'visionOS'].includes(os)) {
        return false
      }
      
      const osDetails = details as any
      return osDetails?.introduced && osDetails.introduced !== 'n/a'
    })
    .map(([os, details]) => ({
      name: os,
      introduced: (details as any)?.introduced || 'n/a',
      allowManualInstall: (details as any)?.allowmanualinstall !== false,
      isDeprecated: (details as any)?.isDeprecated || (details as any)?.deprecated,
      deprecatedVersion: (details as any)?.deprecated
    }))
  
  return supportedPlatforms
}

function highlightSearchTerm(text: string, searchTerm: string): React.ReactNode {
  if (!searchTerm || !text) return text
  
  const lowerText = text.toLowerCase()
  const lowerSearchTerm = searchTerm.toLowerCase()
  
  if (!lowerText.includes(lowerSearchTerm)) return text
  
  const startIndex = lowerText.indexOf(lowerSearchTerm)
  const endIndex = startIndex + searchTerm.length
  
  return (
    <>
      {text.substring(0, startIndex)}
      <mark className="bg-amber-100 text-slate-900 px-0.5 rounded">
        {text.substring(startIndex, endIndex)}
      </mark>
      {text.substring(endIndex)}
    </>
  )
}

function isMatchingKey(key: PolicyKey, searchTerm: string): boolean {
  if (!searchTerm) return false
  
  const escapedTerm = searchTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const wordBoundaryRegex = new RegExp(`\\b${escapedTerm}\\b`, 'i')
  
  return wordBoundaryRegex.test(key.key) ||
         wordBoundaryRegex.test(key.title || '') ||
         wordBoundaryRegex.test(key.content) ||
         (key.subkeys ? key.subkeys.some(subkey => isMatchingKey(subkey, searchTerm)) : false)
}

function flattenKeys(keys: PolicyKey[], policy?: PolicyDefinition): (PolicyKey & { depth: number, isPayloadDeprecated?: boolean, payloadDeprecatedVersions?: string[] })[] {
  const flattened: (PolicyKey & { depth: number, isPayloadDeprecated?: boolean, payloadDeprecatedVersions?: string[] })[] = []
  
  // Get payload-level deprecation info
  const payloadDeprecatedVersions: string[] = []
  if (policy?.isDeprecated && policy.payload?.supportedOS) {
    Object.entries(policy.payload.supportedOS).forEach(([osName, osInfo]) => {
      if (osInfo && typeof osInfo === 'object' && 'deprecated' in osInfo && osInfo.deprecated) {
        payloadDeprecatedVersions.push(`${osName} ${osInfo.deprecated}`)
      }
    })
  }
  
  const MAX_DISPLAY_DEPTH = 3 // Limit visual nesting to prevent UI issues with recursive structures
  
  // Track key names we've seen at each depth to detect recursion
  const keyPathSet = new Set<string>()
  
  const processKey = (key: PolicyKey, depth: number = 0, keyPath: string = '') => {
    const currentPath = keyPath ? `${keyPath}.${key.key}` : key.key
    
    // Check if this exact key path creates a recursive pattern
    // For example: whiteListItem.subApps.whiteListItem indicates recursion
    const isRecursive = keyPath.split('.').includes(key.key)
    
    flattened.push({ 
      ...key, 
      depth,
      isPayloadDeprecated: policy?.isDeprecated || false,
      payloadDeprecatedVersions
    })
    
    // Only process subkeys if:
    // 1. We haven't exceeded the display depth
    // 2. This isn't a recursive reference (same key appearing in its own ancestry)
    if (key.subkeys && key.subkeys.length > 0) {
      if (depth < MAX_DISPLAY_DEPTH && !isRecursive) {
        key.subkeys.forEach(subkey => processKey(subkey, depth + 1, currentPath))
      } else {
        // Add a note that there are more nested levels
        const reason = isRecursive 
          ? `(recursive structure - refers back to ${key.key})` 
          : `(deeply nested - ${key.subkeys.length} subkey${key.subkeys.length !== 1 ? 's' : ''})`
        
        flattened.push({
          key: `↻`,
          title: `[Structure continues recursively]`,
          type: '',
          presence: '',
          content: `This structure continues with ${key.subkeys.length} subkey${key.subkeys.length !== 1 ? 's' : ''} ${reason}. See Apple's documentation for the complete structure.`,
          depth: depth + 1,
          isPayloadDeprecated: policy?.isDeprecated || false,
          payloadDeprecatedVersions
        } as any)
      }
    }
  }
  
  keys.forEach(key => processKey(key))
  return flattened
}

// Server component to render key row
function KeyRow({ keyData, index, searchTerm, policy }: { 
  keyData: PolicyKey & { depth: number, isPayloadDeprecated?: boolean, payloadDeprecatedVersions?: string[] }, 
  index: number, 
  searchTerm: string,
  policy: PolicyDefinition 
}) {
  const depth = keyData.depth
  const isSubkey = depth > 0
  
  return (
    <tr 
      className={`hover:bg-slate-50 ${
        isMatchingKey(keyData, searchTerm) ? 'bg-yellow-50 border-l-4 border-yellow-400' : ''
      } ${isSubkey ? 'bg-slate-25' : ''}`}
    >
      <td className="px-6 py-4">
        <div className="flex flex-col">
          <div className="flex items-center">
            {depth > 0 && (
              <div className="flex items-center mr-2 text-slate-400 text-sm">
                {'└─ '.repeat(depth)}
              </div>
            )}
            <div className="flex items-center gap-2">
              <div className="text-sm font-medium text-slate-900">
                {highlightSearchTerm(keyData.title || keyData.key, searchTerm)}
              </div>
            </div>
          </div>
          <div className={`text-xs text-slate-500 font-mono ${depth > 0 ? 'ml-8' : ''}`}>
            {highlightSearchTerm(keyData.key, searchTerm)}
          </div>
          {(hasDeprecatedOS(keyData.supportedOS) || keyData.isPayloadDeprecated) && (
            <div className={`mt-1 ${depth > 0 ? 'ml-8' : ''}`}>
              <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-red-50 text-red-700 border border-red-200">
                Deprecated ({
                  hasDeprecatedOS(keyData.supportedOS)
                    ? getDeprecatedOSInfo(keyData.supportedOS)
                    : keyData.payloadDeprecatedVersions?.join(', ') || 'entire payload'
                })
              </span>
            </div>
          )}
          {keyData.isNew && (
            <div className={`mt-1 ${depth > 0 ? 'ml-8' : ''}`}>
              <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                New in {keyData.newOSInfo || 'latest OS'}
              </span>
            </div>
          )}
          {keyData.content && (
            <div className={`text-xs mt-1 max-w-md ${depth > 0 ? 'ml-8' : ''} text-slate-600`}>
              {highlightSearchTerm(keyData.content, searchTerm)}
            </div>
          )}
          {keyData.range && (
            <div className={`text-xs text-slate-500 mt-1 ${depth > 0 ? 'ml-8' : ''}`}>
              Range: {keyData.range.min} - {keyData.range.max}
            </div>
          )}
          {keyData.subkeys && keyData.subkeys.length > 0 && (
            <div className={`text-xs text-slate-500 mt-1 ${depth > 0 ? 'ml-8' : ''}`}>
              {keyData.subkeys.length} subkey{keyData.subkeys.length !== 1 ? 's' : ''}
            </div>
          )}
        </div>
      </td>
      <td className="px-6 py-4">
        <span className={`inline-flex px-2 py-1 text-xs font-medium rounded-full ${
          TYPE_COLORS[keyData.type as keyof typeof TYPE_COLORS] || 'bg-slate-100 text-slate-800'
        }`}>
          {formatType(keyData.type)}
        </span>
      </td>
      <td className="px-6 py-4">
        <span className={`inline-flex px-2 py-1 text-xs font-medium rounded-full ${
          keyData.presence === 'required'
            ? 'bg-red-50 text-red-700'
            : 'bg-slate-100 text-slate-600'
        }`}>
          {keyData.presence}
        </span>
      </td>
      <td className="px-6 py-4 text-sm text-slate-600">
        {keyData.default !== undefined ? (
          <code className="bg-slate-100 px-2 py-1 rounded text-xs">
            {String(keyData.default)}
          </code>
        ) : (
          <span className="text-slate-400">—</span>
        )}
      </td>
      <td className="px-6 py-4">
        <div className="flex flex-wrap gap-1">
          {(() => {
            const osInfoList = getSupportedOSForKey(keyData, policy)
            const manualInstallAllowed = osInfoList.some(osInfo => osInfo.allowManualInstall)
            
            return (
              <span
                className={`inline-flex items-center space-x-1 px-2 py-1 rounded-full border text-xs font-medium ${
                  manualInstallAllowed
                    ? 'bg-slate-100 text-slate-600 border-slate-200'
                    : 'bg-red-50 text-red-700 border-red-200'
                }`}
              >
                <span>{manualInstallAllowed ? '✓' : '✗'}</span>
                <span>{manualInstallAllowed ? 'Yes' : 'No'}</span>
              </span>
            )
          })()}
        </div>
      </td>
      <td className="px-6 py-4">
        <div className="flex flex-wrap gap-1">
          {getSupportedOSForKey(keyData, policy).map((osInfo) => {
            const Icon = OS_ICONS[osInfo.name as keyof typeof OS_ICONS]
            // Mark as deprecated if either the OS is deprecated OR the entire payload is deprecated
            const isDeprecated = osInfo.isDeprecated || keyData.isPayloadDeprecated
            
            // Build version info string
            let versionInfo = ''
            if (osInfo.introduced || isDeprecated) {
              const startVersion = osInfo.introduced || 'legacy'
              if (isDeprecated) {
                const endVersion = osInfo.deprecatedVersion || 
                  (keyData.payloadDeprecatedVersions?.find(v => v.includes(osInfo.name))?.split(' ')[1]) || 
                  'deprecated'
                versionInfo = `(${startVersion} - ${endVersion})`
              } else if (osInfo.introduced) {
                versionInfo = `(${startVersion}+)`
              }
            }
            
            return (
              <span
                key={osInfo.name}
                className={`inline-flex items-center space-x-1 px-2 py-1 rounded-full border text-xs font-medium whitespace-nowrap ${
                  isDeprecated
                    ? 'bg-red-50 text-red-700 border-red-200'
                    : OS_COLORS[osInfo.name as keyof typeof OS_COLORS]
                }`}
              >
                {Icon && <Icon className="w-3 h-3 flex-shrink-0" />}
                <span className="flex-shrink-0">
                  {osInfo.name} {versionInfo}
                </span>
              </span>
            )
          })}
        </div>
      </td>
    </tr>
  )
}

export async function generateMetadata(props: PolicyDetailProps): Promise<Metadata> {
  const searchParams = await props.searchParams
  const payloadType = searchParams.type ? decodeURIComponent(searchParams.type) : null
  const branch = searchParams.branch || 'release'
  
  if (!payloadType) {
    return {
      title: 'Policy Not Found - Apple Device Policy Explorer',
      description: 'The requested policy could not be found.'
    }
  }

  const policy = await getPolicyDetail(payloadType, branch)
  
  if (!policy) {
    return {
      title: `${payloadType} - Policy Not Found - Apple Device Policy Explorer`,
      description: `The policy ${payloadType} could not be found in the ${branch} branch.`
    }
  }

  // Include branch in canonical URL to avoid duplicate content issues
  const canonicalUrl = `${siteUrl()}/detail?type=${encodeURIComponent(payloadType)}&branch=${encodeURIComponent(branch)}`

  return {
    title: `${policy.title} - Apple Device Policy Explorer`,
    description: `${policy.description} Configuration for ${Object.keys(policy.payload.supportedOS).join(', ')}. ${policy.payloadkeys?.length || 0} configuration keys available.`,
    alternates: {
      canonical: canonicalUrl
    },
    openGraph: {
      title: `${policy.title} - Apple Device Policy Explorer`,
      description: policy.description,
      type: 'article',
      siteName: 'Apple Device Policy Explorer',
      url: canonicalUrl
    },
    twitter: {
      card: 'summary_large_image',
      title: `${policy.title} - Apple Device Policy Explorer`,
      description: policy.description
    }
  }
}

export default async function PolicyDetail(props: PolicyDetailProps) {
  const searchParams = await props.searchParams
  const payloadType = searchParams.type ? decodeURIComponent(searchParams.type) : null
  const branch = searchParams.branch || 'release'
  const searchTerm = searchParams.search || ''
  const osParam = searchParams.os || ''
  const categoryParam = searchParams.category || ''
  const statusFilter = searchParams.status || 'all'
  const graphView = searchParams.view === 'graph'
  
  // Construct the back URL with preserved filters
  const getBackUrl = () => {
    const params = new URLSearchParams()
    
    if (branch !== 'release') {
      params.set('branch', branch)
    }
    
    if (searchTerm) {
      params.set('search', searchTerm)
    }
    
    if (osParam) {
      params.set('os', osParam)
    }
    
    if (categoryParam) {
      params.set('category', categoryParam)
    }
    
    if (statusFilter && statusFilter !== 'all') {
      params.set('status', statusFilter)
    }
    
    if (graphView && payloadType) params.set('policy', payloadType)
    const queryString = params.toString()
    const path = graphView ? '/graph' : '/'
    return `${path}${queryString ? `?${queryString}` : ''}`
  }

  if (!payloadType) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center">
        <div className="text-center">
          <p className="text-red-600 mb-4">Invalid policy type</p>
          <Link
            href="/"
            className="px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 transition-colors text-sm font-medium"
          >
            Back to Explorer
          </Link>
        </div>
      </div>
    )
  }

  const policy = await getPolicyDetail(payloadType, branch)
  
  if (!policy) {
    notFound()
  }

  const flattenedKeys = flattenKeys(policy.payloadkeys, policy)
  
  // Check if the entire policy is new (for the selected OS if specified)
  const isPolicyNewForOS = policy.isNew && policy.newOSInfo && 
    (!osParam || policy.newOSInfo.includes(osParam))
  
  // Filter keys based on status filter and OS filter
  let filteredKeys = flattenedKeys
  
  if (statusFilter === 'new') {
    // If the entire policy is new for this OS, show all keys
    if (isPolicyNewForOS) {
      // Show all keys since the entire payload is new
      filteredKeys = flattenedKeys
    } else {
      // Filter to only keys that are new
      filteredKeys = flattenedKeys.filter(key => {
        if (!key.isNew) return false
        // If OS is specified, also check the key is new for that OS
        if (osParam && key.newOSInfo) {
          return key.newOSInfo.includes(osParam)
        }
        return true
      })
    }
  } else if (statusFilter === 'deprecated') {
    filteredKeys = flattenedKeys.filter(key => hasDeprecatedOS(key.supportedOS) || key.isPayloadDeprecated)
  }
  
  // Count how many keys match each filter (considering OS filter)
  const newKeysCount = isPolicyNewForOS 
    ? flattenedKeys.length  // All keys are "new" if the payload is new
    : flattenedKeys.filter(key => {
        if (!key.isNew) return false
        if (osParam && key.newOSInfo) {
          return key.newOSInfo.includes(osParam)
        }
        return true
      }).length
  const deprecatedKeysCount = flattenedKeys.filter(key => hasDeprecatedOS(key.supportedOS) || key.isPayloadDeprecated).length

  return (
    <div className="min-h-screen bg-slate-100">
      <div className="container mx-auto px-4 py-8 max-w-6xl">
        {/* Header */}
        <div className="mb-6">
          <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
            <Link href={getBackUrl()} className="inline-flex items-center text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors">
              <ArrowLeft className="w-4 h-4 mr-1.5" />
              {graphView ? 'Back to Visual Graph' : 'Back to Explorer'}
            </Link>
            <div className="flex items-center gap-2">
              <a
                href={getGitHubYamlUrl(payloadType, branch, policy)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-3.5 py-2 bg-white text-slate-700 border border-slate-300 rounded-md hover:border-slate-400 hover:text-slate-900 transition-colors text-sm font-medium"
              >
                <ExternalLink className="w-4 h-4" />
                <span>GitHub YAML</span>
              </a>
              {branch === 'release' && (
                <a
                  href={getAppleDocsUrl(policy.title)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-3.5 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 transition-colors text-sm font-medium"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>Apple Docs</span>
                </a>
              )}
            </div>
          </div>

          <div className="bg-white rounded-lg border border-slate-300 shadow-sm p-6">
            <div className="flex items-center gap-3 mb-2">
              <h1 className="text-3xl font-bold text-slate-900 break-words">
                {highlightSearchTerm(policy.title, searchTerm)}
                <span className="sr-only"> ({policy.payload.payloadtype})</span>
              </h1>
              {policy.isDeprecated && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-50 text-red-700 border border-red-200">
                  Deprecated ({getDeprecatedOSInfo(policy.payload.supportedOS)})
                </span>
              )}
              {policy.isNew && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                  New in {policy.newOSInfo || 'latest OS'}
                </span>
              )}
            </div>
            <div className="text-sm font-medium text-slate-500 mb-4 font-mono break-words">
              {policy.payload.payloadtype}
            </div>
            <p className="text-lg text-slate-600 mb-4 break-words">
              {highlightSearchTerm(policy.description, searchTerm)}
            </p>
            
            {/* Search indicator */}
            {searchTerm && (
              <div className="mb-4 p-3 bg-slate-50 border border-slate-200 rounded-md">
                <div className="flex items-center space-x-2">
                  <Search className="w-4 h-4 text-slate-400" />
                  <span className="text-sm font-medium text-slate-700">
                    Showing results for: <span className="font-mono bg-amber-100 px-2 py-0.5 rounded">{searchTerm}</span>
                  </span>
                </div>
                <div className="text-xs text-slate-500 mt-1">
                  Matching settings are highlighted below
                </div>
              </div>
            )}
            
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex flex-wrap gap-2">
                {Object.entries(policy.payload.supportedOS)
                  .filter(([os, details]) => {
                    if (!['iOS', 'macOS', 'tvOS', 'watchOS', 'visionOS'].includes(os)) {
                      return false
                    }
                    
                    const osDetails = details as any
                    return osDetails?.introduced && osDetails.introduced !== 'n/a'
                  })
                  .map(([os, details]) => {
                  const Icon = OS_ICONS[os as keyof typeof OS_ICONS]
                  const osDetails = details as any
                  return (
                    <span
                      key={os}
                      className={`inline-flex items-center space-x-1 px-3 py-1 rounded-full border text-sm font-medium ${
                        OS_COLORS[os as keyof typeof OS_COLORS]
                      }`}
                    >
                      {Icon && <Icon className="w-4 h-4" />}
                      <span>{os}</span>
                      {osDetails.introduced && osDetails.introduced !== 'n/a' && (
                        <span className="text-slate-500">
                          ({osDetails.introduced}
                          {osDetails.deprecated && ` - ${osDetails.deprecated}`})
                        </span>
                      )}
                    </span>
                  )
                })}
              </div>
              <div className="text-sm text-slate-600 bg-slate-50 px-3 py-1 rounded-full font-medium border border-slate-200">
                Branch: {branch}
              </div>
            </div>
          </div>
        </div>

        {/* Settings Table */}
        <div className="bg-white rounded-lg border border-slate-300 shadow-sm overflow-hidden">
          {/* New Payload Banner - show when entire payload is new */}
          {isPolicyNewForOS && statusFilter === 'new' && (
            <div className="bg-emerald-50 border-b border-emerald-200 px-6 py-4">
              <div className="flex items-center gap-3">
                <div className="flex-shrink-0">
                  <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-emerald-100">
                    <svg className="w-5 h-5 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                  </span>
                </div>
                <div>
                  <p className="text-sm font-medium text-emerald-800">
                    This entire payload is new in {policy?.newOSInfo}
                  </p>
                  <p className="text-sm text-emerald-600">
                    All {flattenedKeys.length} settings below were introduced with this payload.
                  </p>
                </div>
              </div>
            </div>
          )}
          
          <div className="p-6 border-b border-slate-200">
            <div className="flex items-center justify-between flex-wrap gap-4">
              <h2 className="text-2xl font-semibold text-slate-900">
                Settings ({filteredKeys.length}{statusFilter !== 'all' ? ` of ${flattenedKeys.length}` : ''})
              </h2>
              {/* Filter status indicator */}
              {statusFilter !== 'all' && (
                <div className="flex items-center gap-2">
                  <span className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium ${
                    statusFilter === 'new' 
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' 
                      : 'bg-red-100 text-red-800 border border-red-200'
                  }`}>
                    Showing: {statusFilter === 'new' ? (isPolicyNewForOS ? `All keys (new payload)` : `New keys (${newKeysCount})`) : `Deprecated keys (${deprecatedKeysCount})`}
                  </span>
                  <Link 
                    href={`/detail?type=${encodeURIComponent(payloadType)}&branch=${encodeURIComponent(branch)}${searchTerm ? `&search=${encodeURIComponent(searchTerm)}` : ''}${osParam ? `&os=${osParam}` : ''}${categoryParam ? `&category=${categoryParam}` : ''}${graphView ? '&view=graph' : ''}`}
                    className="text-sm text-slate-500 hover:text-slate-700 underline"
                  >
                    Show all
                  </Link>
                </div>
              )}
            </div>
          </div>
          
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Setting
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Type
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Required
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Default
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Manual Install
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Supported OS
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-200">
                {filteredKeys.map((key, index) => (
                  <KeyRow 
                    key={`${key.key}-${index}-${key.depth}`}
                    keyData={key} 
                    index={index} 
                    searchTerm={searchTerm}
                    policy={policy}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}
