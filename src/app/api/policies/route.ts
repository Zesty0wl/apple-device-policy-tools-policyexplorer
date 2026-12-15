import { openBranch } from '@/lib/policyData'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const data = await openBranch(new URL(request.url).searchParams.get('branch'))
  const [policies, status] = await Promise.all([data.policiesJson(), data.status()])
  const rest = JSON.stringify({
    branch: data.branch,
    availableBranches: data.availableBranches,
    cacheStatus: {
      isReady: status.isReady,
      policyCount: status.policyCount,
      updateInProgress: status.updateInProgress,
      lastUpdated: status.lastUpdated,
    },
  })
  // The list is about 1 MB and already stored as JSON, so join it in rather than parsing and rebuilding it.
  return new Response(`{"policies":${policies},${rest.slice(1)}`, {
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache, no-store, must-revalidate' },
  })
}
