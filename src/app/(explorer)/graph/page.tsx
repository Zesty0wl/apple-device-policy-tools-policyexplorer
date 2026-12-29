import type { Metadata } from 'next'
import { getPolicyGraphSnapshot } from '@/lib/policyGraphData'
import { pageMetadata } from '@/lib/pageMetadata'
import { graphPolicy } from '@/lib/policyList'
import PolicyGraphClient from './PolicyGraphClient'

export const dynamic = 'force-dynamic'

export const generateMetadata = (): Metadata => pageMetadata({
  title: 'Policy Graph | Apple Device Policy Explorer',
  description: 'See how Apple’s MDM and DDM policies relate to each other, in an interactive graph.',
  path: '/graph',
})

export default async function PolicyGraphPage(props: {
  searchParams: Promise<{ branch?: string; search?: string; os?: string; category?: string; status?: string; topic?: string; policy?: string }>
}) {
  const searchParams = await props.searchParams
  const snapshot = await getPolicyGraphSnapshot(searchParams.branch)
  return <PolicyGraphClient initialSnapshot={{ ...snapshot, policies: snapshot.policies.map(graphPolicy) }} initialFilters={searchParams} />
}
