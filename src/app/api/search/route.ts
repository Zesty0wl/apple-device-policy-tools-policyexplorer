import { notAPolicy } from '@/lib/commonNames'
import { equivalents } from '@/lib/equivalents'
import { openBranch } from '@/lib/policyData'
import { filterPolicies, getMatchingKeys, resolveSearch } from '@/lib/policyFilter'
import { siteUrl } from '@/lib/site'

// Force dynamic rendering to prevent static generation caching
export const dynamic = 'force-dynamic'

// OS values exactly as stored on PolicySummary.supportedOS. The filter does an
// exact `includes`, so the param must normalize to one of these.
const VALID_OS = ['iOS', 'macOS', 'tvOS', 'watchOS', 'visionOS']
const OS_ALIASES: Record<string, string> = {
  ios: 'iOS',
  ipados: 'iOS',
  macos: 'macOS',
  osx: 'macOS',
  tvos: 'tvOS',
  watchos: 'watchOS',
  visionos: 'visionOS',
}

function normalizeOS(raw: string | null): string | null {
  if (!raw) return null
  const exact = VALID_OS.find(os => os === raw)
  if (exact) return exact
  return OS_ALIASES[raw.toLowerCase()] || null
}

function toInt(raw: string | null, fallback: number): number {
  const n = parseInt(raw || '', 10)
  return Number.isFinite(n) ? n : fallback
}

// Compact, server-filtered search for AI agents and tools.
// Returns small result rows (no full key dumps) plus a `detailUrl` the agent
// follows to GET /api/policy/{payloadType} for the authoritative full record.
// Shares its filtering logic with the human UI via src/lib/policyFilter.ts.
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)

    const q = (searchParams.get('q') || '').trim()
    const os = normalizeOS(searchParams.get('os'))
    const categoryParam = (searchParams.get('category') || '').toLowerCase()
    const statusParam = (searchParams.get('status') || '').toLowerCase()
    const requestedBranch = searchParams.get('branch')

    const limit = Math.min(Math.max(toInt(searchParams.get('limit'), 25), 1), 100)
    const offset = Math.max(toInt(searchParams.get('offset'), 0), 0)

    // Map the friendly category param to the raw category strings the shared
    // filter expects: 'mdm' -> exact 'Configuration Profile', 'ddm' -> any 'Declarative*'.
    const selectedCategory =
      categoryParam === 'mdm' ? 'Configuration Profile'
      : categoryParam === 'ddm' ? 'Declarative'
      : null

    const statusFilter: 'all' | 'new' | 'deprecated' =
      statusParam === 'new' ? 'new'
      : statusParam === 'deprecated' ? 'deprecated'
      : 'all'

    const data = await openBranch(requestedBranch)
    const { branch: effectiveBranch, availableBranches } = data
    const allPolicies = await data.policies()
    const searched = resolveSearch(allPolicies, q)
    const matched = filterPolicies(allPolicies, {
      searchTerm: searched,
      selectedOS: os,
      selectedCategory,
      statusFilter,
    })

    const total = matched.length
    const page = matched.slice(offset, offset + limit)

    const results = page.map(policy => {
      const detailUrl = `${siteUrl()}/api/policy/${encodeURIComponent(policy.payloadType)}?branch=${encodeURIComponent(effectiveBranch)}`

      const item: Record<string, unknown> = {
        payloadType: policy.payloadType,
        identifier: policy.identifier ?? policy.payloadType,
        title: policy.title,
        description: policy.description,
        category: policy.category,
        supportedOS: policy.supportedOS,
        keyCount: policy.keyCount,
        isNew: !!policy.isNew,
        isDeprecated: !!policy.isDeprecated,
        detailUrl,
      }
      if (policy.newOSInfo) item.newOSInfo = policy.newOSInfo
      if (policy.payloadRemoved) item.removed = policy.payloadRemoved
      const newer = equivalents(policy.payloadType)
      if (newer.length) item.newerEquivalents = newer
      if (policy.deprecatedOSInfo) item.deprecatedOSInfo = policy.deprecatedOSInfo

      // Surface WHY a policy matched a text query without dumping every key.
      if (q) {
        const matching = getMatchingKeys(policy, searched, Infinity)
        item.matchedKeyCount = matching.length
        item.matchedKeys = matching.slice(0, 5).map(k => ({ key: k.key, title: k.title }))
      }

      return item
    })

    return Response.json({
      query: {
        q: q || null,
        // Set if q found nothing and something close to it was searched for instead.
        ...(searched !== q && { corrected: searched }),
        os,
        ...(searchParams.get('os') && !os && { unknownOS: searchParams.get('os') }),
        category: selectedCategory,
        status: statusFilter,
        // Why nothing was found, if no policy could ever set it.
        ...(!total && q && notAPolicy(q) && { note: notAPolicy(q) }),
      },
      branch: effectiveBranch,
      availableBranches,
      total,
      limit,
      offset,
      count: results.length,
      results,
    }, {
      headers: {
        // Derivable + refreshed hourly upstream: cacheable, unlike /api/policies.
        'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
      },
    })
  } catch (error) {
    console.error('Search API error:', error)
    return Response.json(
      { error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
