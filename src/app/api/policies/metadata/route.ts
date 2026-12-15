import { openBranch } from '@/lib/policyData'

export const dynamic = 'force-dynamic'

const FRESH_FOR = 2 * 60 * 60 * 1000 // the data is checked hourly, so two missed checks means something is wrong

export async function GET() {
  const data = await openBranch()
  const status = await data.status()
  return Response.json({
    lastUpdated: status.lastUpdated,
    lastGitHubCheck: status.lastChecked,
    commitSha: data.version?.sha ?? null,
    commitDate: data.version?.commitDate ?? null,
    totalPolicies: status.policyCount,
    cacheStatus: Date.now() - Date.parse(status.lastChecked) < FRESH_FOR ? 'fresh' : 'stale',
  }, { headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' } })
}
