import { openBranch } from '@/lib/policyData'

export const dynamic = 'force-dynamic'

export async function GET() {
  const data = await openBranch()
  const [status, stats] = await Promise.all([data.status(), data.stats()])
  return Response.json(
    { status, stats, message: status.isReady ? 'Cache ready' : 'Waiting for the first update' },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}
