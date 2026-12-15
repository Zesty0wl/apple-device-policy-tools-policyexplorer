import type { Metadata } from 'next'
import { getPolicyGraphSnapshot } from '@/lib/policyGraphData'
import { siteUrl } from '@/lib/site'
import PolicyGraphClient from './PolicyGraphClient'

export const dynamic = 'force-dynamic'

export const generateMetadata = (): Metadata => ({
  title: { absolute: 'Visual Policy Graph | Apple Device Policy Explorer' },
  description: 'Explore Apple MDM and DDM policies, their settings, and documented relationships in an interactive visual graph.',
  alternates: { canonical: `${siteUrl()}/graph` },
})

export default async function PolicyGraphPage(props: {
  searchParams: Promise<{ branch?: string; search?: string; os?: string; category?: string; status?: string; topic?: string; policy?: string }>
}) {
  const searchParams = await props.searchParams
  return <PolicyGraphClient initialSnapshot={await getPolicyGraphSnapshot(searchParams.branch)} initialFilters={searchParams} />
}
