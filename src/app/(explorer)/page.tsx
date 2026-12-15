import { openBranch } from '@/lib/policyData'
import PolicyExplorerClient from './PolicyExplorerClient'

export const dynamic = 'force-dynamic'

interface PageProps {
  searchParams: Promise<{ branch?: string }>
}

export default async function PolicyExplorerPage({ searchParams }: PageProps) {
  // The full list is rendered on the server so the HTML has real policy content
  // for search engines. The client applies any filters from the URL.
  const data = await openBranch((await searchParams).branch)

  return (
    <PolicyExplorerClient
      initialPolicies={await data.policies()}
      availableBranches={data.availableBranches}
      initialBranch={data.branch}
    />
  )
}
