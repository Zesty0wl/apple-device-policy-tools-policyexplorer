import { getPolicyGraphSnapshot } from '@/lib/policyGraphData'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  try {
    const snapshot = await getPolicyGraphSnapshot(new URL(request.url).searchParams.get('branch'))
    return Response.json(snapshot, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('Policy graph error:', error)
    return Response.json({ error: 'Unable to load the policy graph.' }, { status: 500 })
  }
}
