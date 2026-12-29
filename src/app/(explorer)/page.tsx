import Link from 'next/link'
import { openBranch } from '@/lib/policyData'
import { initialMatches, listItem } from '@/lib/policyList'
import { firstValues } from '@/lib/utils'
import PolicyExplorerClient from './PolicyExplorerClient'

export const dynamic = 'force-dynamic'

interface PageProps {
  searchParams: Promise<Partial<Record<'branch' | 'search' | 'q', string | string[]>>>
}

export default async function PolicyExplorerPage({ searchParams }: PageProps) {
  const { branch, q, search = q } = firstValues(await searchParams)
  const data = await openBranch(branch)
  const policies = await data.policies()

  return (
    <main className="min-h-screen bg-slate-100">
      <PolicyExplorerClient
        key={data.branch}
        list={policies.map(listItem)}
        matches={search?.trim() ? initialMatches(policies, search) : null}
        availableBranches={data.availableBranches}
        branch={data.branch}
        ready={data.ready}
      />
      <section aria-labelledby="about-heading" className="mx-auto max-w-6xl px-4 pb-12">
        <h2 id="about-heading" className="text-base font-semibold text-slate-900">About this reference</h2>
        <p className="mt-1 max-w-prose text-sm leading-6 text-slate-600">
          Every configuration profile payload (MDM) and declaration (DDM) that Apple publishes, checked for changes every
          hour. Use it to plan and check policies for Microsoft Intune, Jamf or any other device management service. You can
          also see <Link href="/report" className="text-indigo-700 underline underline-offset-2 hover:text-indigo-900">what changed in each OS version</Link> or{' '}
          <Link href="/for-agents" className="text-indigo-700 underline underline-offset-2 hover:text-indigo-900">give the data to an AI assistant</Link>.
        </p>
      </section>
    </main>
  )
}
