import { hasBranch, openBranch } from '@/lib/policyData'

export const dynamic = 'force-dynamic'

export async function GET(request: Request, { params }: { params: Promise<{ type: string }> }) {
  const payloadType = decodeURIComponent((await params).type)
  const branch = new URL(request.url).searchParams.get('branch') || 'release'
  const policy = (await hasBranch(branch)) ? await (await openBranch(branch)).detail(payloadType) : null
  if (!policy) return Response.json({ error: `Policy file not found: ${payloadType}` }, { status: 404 })
  return Response.json(policy, {
    headers: { 'Cache-Control': 'public, s-maxage=1800, stale-while-revalidate=3600' },
  })
}
