import { NextResponse } from 'next/server'
import { openBranch } from '@/lib/policyData'
import { siteUrl } from '@/lib/site'

// Force dynamic rendering so the index reflects the live cache.
export const dynamic = 'force-dynamic'

// /llms-full.txt — one line per policy so an agent can grok the entire namespace
// in a single fetch, then drill into specifics via /api/policy/{payloadType}.
// Keys are intentionally omitted here (too large); use /api/policy for those.
export async function GET() {
  const BASE_URL = siteUrl()
  try {
    const data = await openBranch()
    const { branch } = data
    const [policies, status] = await Promise.all([data.policies(), data.status()])
    const lastUpdated = data.ready ? status.lastUpdated : 'unknown'

    const lines = policies.map(p => {
      const cat = p.category === 'Configuration Profile' ? 'MDM'
        : p.category.includes('Declarative') ? `DDM:${p.category.replace('Declarative ', '')}`
        : p.category
      const flags = [p.isNew ? 'new' : null, p.isDeprecated ? 'deprecated' : null]
        .filter(Boolean).join(',')
      const os = p.supportedOS.join(',')
      return `- ${p.payloadType} — ${p.title} — [${os}] — ${cat} — ${p.keyCount} keys${flags ? ` — ${flags}` : ''}`
    })

    const body = `# Apple Device Policy Explorer — full policy index (branch: ${branch})

Overview and API docs: ${BASE_URL}/llms.txt
Fetch full detail for any entry: ${BASE_URL}/api/policy/{payloadType}?branch=${branch}

Total: ${policies.length} policies. Data last updated: ${lastUpdated}.
Format: payloadType — title — [supported OS] — category — key count — flags

${lines.join('\n')}
`

    return new NextResponse(body, {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=3600, s-maxage=3600',
      },
    })
  } catch (error) {
    console.error('Error generating llms-full.txt:', error)
    return new NextResponse(
      `# Apple Device Policy Explorer — full index unavailable\n\nSee ${BASE_URL}/llms.txt\n`,
      {
        status: 200,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'public, max-age=300, s-maxage=300',
        },
      }
    )
  }
}
