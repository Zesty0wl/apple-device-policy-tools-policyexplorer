import { AGENT_FILES } from '@/generated/agents'
import { openBranch } from '@/lib/policyData'
import { siteUrl } from '@/lib/site'

export const dynamic = 'force-dynamic'

/** The downloadable agent definitions, pointed at this copy of the explorer. Sources are in src/agents. */
export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params
  if (!Object.hasOwn(AGENT_FILES, file)) return new Response('Not found', { status: 404 })
  // Apple's pre-release branch is renamed for each OS version, so the examples use whichever one exists now.
  const seed = (await openBranch()).availableBranches.find(b => b !== 'release') ?? 'release'
  const text = AGENT_FILES[file]!.replaceAll('{{SITE_URL}}', siteUrl()).replaceAll('{{SEED_BRANCH}}', seed)
  return new Response(text, {
    headers: { 'Content-Type': 'text/markdown; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  })
}
