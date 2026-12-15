import { openBranch } from '@/lib/policyData'
import ReportClient from './ReportClient'

export const dynamic = 'force-dynamic'

interface PageProps {
  searchParams: Promise<{ branch?: string }>
}

export default async function ReportPage({ searchParams }: PageProps) {
  const data = await openBranch((await searchParams).branch)

  return (
    <ReportClient
      initialPolicies={await data.policies()}
      availableBranches={data.availableBranches}
      initialBranch={data.branch}
    />
  )
}
