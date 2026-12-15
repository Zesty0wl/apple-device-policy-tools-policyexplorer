import { openBranch } from './policyData'
import type { PolicyGraphData } from './policyGraph'

export interface PolicyGraphSnapshot extends PolicyGraphData {
  branch: string
  availableBranches: string[]
  sourceCount: number
  ready: boolean
}

export async function getPolicyGraphSnapshot(requestedBranch?: string | null): Promise<PolicyGraphSnapshot> {
  const { branch, availableBranches, ready, graph } = await openBranch(requestedBranch)
  return { ...(await graph()), branch, availableBranches, ready }
}
