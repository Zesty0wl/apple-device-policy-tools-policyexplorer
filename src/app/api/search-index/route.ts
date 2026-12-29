import { openBranch } from '@/lib/policyData'
import { searchIndex } from '@/lib/policyList'

export const dynamic = 'force-dynamic'

/** The text of every setting, for searching in the browser. Agents should use /api/search. */
export async function GET(request: Request) {
  const data = await openBranch(new URL(request.url).searchParams.get('branch'))
  return Response.json(searchIndex(await data.policies()), {
    headers: { 'Cache-Control': 'public, max-age=300, s-maxage=300' },
  })
}
