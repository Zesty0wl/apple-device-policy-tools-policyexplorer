import { NextResponse } from 'next/server'
import { buildOpenApiSpec } from '@/lib/openapiSpec'
import { openBranch } from '@/lib/policyData'

// Force dynamic so info.description reflects the live data version / timestamp.
export const dynamic = 'force-dynamic'

// Machine-readable OpenAPI 3.1 contract for the agent-facing endpoints.
// Also reachable at /.well-known/openapi.json (via a rewrite in next.config.js).
export async function GET() {
  const data = await openBranch()
  const { version, lastUpdated } = await data.status()
  return NextResponse.json(buildOpenApiSpec({ dataVersion: version, lastUpdated: data.ready ? lastUpdated : undefined }), {
    headers: {
      'Cache-Control': 'public, max-age=3600, s-maxage=3600',
    },
  })
}
