import { openBranch } from '@/lib/policyData'
import { PLATFORMS } from '@/lib/availability'
import { buildReport } from '@/lib/report'
import { siteUrl } from '@/lib/site'

export const dynamic = 'force-dynamic'

const entry = (loc: string, lastmod: string, changefreq: string, priority: string) => `  <url>
    <loc>${loc.replaceAll('&', '&amp;')}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>${changefreq}</changefreq>
    <priority>${priority}</priority>
  </url>`

export async function GET() {
  const base = siteUrl()
  const first = await openBranch()
  const { lastUpdated } = await first.status()
  const entries = [entry(base, lastUpdated, 'weekly', '1.0'), entry(`${base}/for-agents`, lastUpdated, 'monthly', '0.7'), entry(`${base}/graph`, lastUpdated, 'weekly', '0.5')]
  const released = await first.policies()
  for (const os of PLATFORMS) {
    const { version } = buildReport(released, os)
    if (version) entries.push(entry(`${base}/report?os=${os}&version=${version}`, lastUpdated, 'weekly', '0.7'))
  }
  for (const branch of first.availableBranches) {
    const release = branch === 'release'
    for (const policy of await (await openBranch(branch)).policies()) {
      entries.push(entry(
        `${base}/detail?type=${encodeURIComponent(policy.payloadType)}&branch=${encodeURIComponent(branch)}`,
        lastUpdated, release ? 'monthly' : 'weekly', release ? '0.8' : '0.6',
      ))
    }
  }
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.join('\n')}
</urlset>`, {
    headers: { 'Content-Type': 'application/xml', 'Cache-Control': 'public, max-age=3600, s-maxage=3600' },
  })
}
