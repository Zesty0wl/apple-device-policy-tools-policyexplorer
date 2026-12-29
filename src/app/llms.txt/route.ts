import { NextResponse } from 'next/server'
import { openBranch } from '@/lib/policyData'
import { siteUrl } from '@/lib/site'

// Force dynamic rendering so counts/freshness reflect the live cache.
export const dynamic = 'force-dynamic'

const OS_ORDER = ['iOS', 'macOS', 'tvOS', 'watchOS', 'visionOS']

// /llms.txt — the entry point an AI agent reads first when handed the site URL.
// Describes the dataset, its freshness, the search-then-drill-down API, and
// worked examples, all as plain markdown (the llms.txt convention).
export async function GET() {
  const BASE_URL = siteUrl()
  try {
    const data = await openBranch()
    const { branch, availableBranches: branches } = data
    const [policies, status, latestVersions] = await Promise.all([data.policies(), data.status(), data.latestVersions()])

    const total = policies.length
    const mdmCount = policies.filter(p => p.category === 'Configuration Profile').length
    const ddmCount = policies.filter(p => p.category.includes('Declarative')).length

    const osCounts: Record<string, number> = {}
    for (const p of policies) {
      for (const os of p.supportedOS) osCounts[os] = (osCounts[os] || 0) + 1
    }

    const osLines = OS_ORDER
      .filter(os => osCounts[os])
      .map(os => {
        const ver = latestVersions[os] ? ` (latest ${latestVersions[os]})` : ''
        return `  - ${os}${ver}: ${osCounts[os]} payloads`
      })
      .join('\n')

    const lastUpdated = data.ready ? status.lastUpdated : 'unknown'

    const body = `# Apple Device Policy Explorer

> A read-only, hourly-refreshed mirror of Apple's official device-management
> definitions (github.com/apple/device-management): MDM Configuration Profile
> payloads and Declarative Device Management (DDM) declarations, with per-OS
> version availability. Use this to design or troubleshoot Apple MDM/DDM policies
> with accurate payload types, keys, and OS support — instead of guessing.

## Dataset summary (branch: ${branch})

- Total policies: ${total} (${mdmCount} MDM Configuration Profiles, ${ddmCount} Declarative declarations)
- Supported platforms:
${osLines || '  - (cache warming — retry shortly)'}
- Source: github.com/apple/device-management, mirrored hourly
- Data last updated: ${lastUpdated}
- Branches available: ${branches.join(', ')} (default: ${branch})

## How to use this data (search → drill down)

1. Search for relevant payloads with \`GET /api/search\` (compact results).
2. Take a result's \`payloadType\` and fetch the full record (every key, type,
   default, per-OS introduced/deprecated version) with \`GET /api/policy/{payloadType}\`.

A machine-readable OpenAPI 3.1 contract is at ${BASE_URL}/openapi.json
(also at ${BASE_URL}/.well-known/openapi.json).
A full one-line-per-policy index is at ${BASE_URL}/llms-full.txt

## Endpoints

### GET /api/search
Compact, filtered, paginated search. Returns small rows plus a \`detailUrl\`.
Query parameters:
- \`q\`        free text; every word must match the title, identifier, description or one key. Best match first. If
             nothing does, a close match is used and \`query.corrected\` says what was searched for
- \`os\`       one of iOS, macOS, tvOS, watchOS, visionOS. Anything else is ignored and returned as \`query.unknownOS\`
- \`category\` \`mdm\` (Configuration Profile) or \`ddm\` (Declarative)
- \`status\`   \`new\` (added in any update to the newest major OS version) or \`deprecated\`
- \`branch\`   defaults to \`release\`
- \`limit\`    default 25, max 100
- \`offset\`   default 0
Response: \`{ query, branch, total, limit, offset, count, results[] }\` where each
result is \`{ payloadType, identifier, title, description, category, supportedOS[], keyCount,
isNew, isDeprecated, removed?, newerEquivalents?, detailUrl, matchedKeys?, matchedKeyCount? }\`.

### GET /api/policy/{payloadType}
The full policy definition for one payload: all keys with types, defaults,
descriptions, and per-OS introduced/deprecated versions. \`?branch=\` optional.
This is the authoritative record to use when generating a policy.

### GET /api/policies
The entire policy list for a branch (heavy — includes all keys). Prefer
/api/search for normal use. \`?branch=\` optional.

## Worked examples

Find Wi-Fi related payloads on macOS:
\`\`\`
curl "${BASE_URL}/api/search?q=wifi&os=macOS&limit=5"
\`\`\`

Find what's new in Declarative Device Management:
\`\`\`
curl "${BASE_URL}/api/search?status=new&category=ddm"
\`\`\`

Drill into the passcode payload for full keys and version availability:
\`\`\`
curl "${BASE_URL}/api/policy/com.apple.mobiledevice.passwordpolicy?branch=release"
\`\`\`

## Notes

- Matching is by parts of words, ignoring case. It isn't semantic; spelling is corrected only when nothing matches. Try specific
  terms (e.g. "passcode", "firewall", "softwareupdate") and the payloadType.
- Data tracks Apple's repo and refreshes hourly; "new"/"deprecated" flags are
  computed against each branch's latest discovered OS versions.
- This service mirrors Apple's published definitions; always validate generated
  profiles against the target OS versions.
`

    return new NextResponse(body, {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=3600, s-maxage=3600',
      },
    })
  } catch (error) {
    console.error('Error generating llms.txt:', error)
    const fallback = `# Apple Device Policy Explorer

A read-only mirror of Apple's device-management definitions (MDM + DDM).

Search:  ${BASE_URL}/api/search?q=passcode
Detail:  ${BASE_URL}/api/policy/{payloadType}
OpenAPI: ${BASE_URL}/openapi.json
Index:   ${BASE_URL}/llms-full.txt
`
    return new NextResponse(fallback, {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=300, s-maxage=300',
      },
    })
  }
}
