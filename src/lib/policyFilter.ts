import type { PolicySummary } from './policyTypes'

// Shared policy filtering used by BOTH the human UI (PolicyExplorerClient) and
// the agent-facing /api/search endpoint, so both apply identical semantics.
// Extracted verbatim from PolicyExplorerClient so search results match the
// "Showing N of M" the UI shows for the same filters.

export interface PolicyFilterOptions {
  searchTerm?: string
  selectedOS?: string | null
  // Raw category string: 'Configuration Profile' for an exact match, or
  // 'Declarative' to match any of the declarative categories.
  selectedCategory?: string | null
  statusFilter?: 'all' | 'new' | 'deprecated'
}

// Case-insensitive substring match (NOT fuzzy) — the explorer's match semantics.
export function isWordMatch(text: string | undefined | null, searchTerm: string): boolean {
  if (!text || !searchTerm) return false
  return text.toLowerCase().includes(searchTerm.toLowerCase())
}

// Pure filter — returns the matching policies rather than mutating React state.
export function filterPolicies(
  policies: PolicySummary[],
  { searchTerm = '', selectedOS = null, selectedCategory = null, statusFilter = 'all' }: PolicyFilterOptions
): PolicySummary[] {
  let filtered = policies

  // Filter by search term - search in title, description, payloadType, and individual keys
  if (searchTerm && searchTerm.trim().length > 0) {
    filtered = filtered.filter(policy => {
      const titleMatch = policy.title && isWordMatch(policy.title, searchTerm)
      const descriptionMatch = policy.description && isWordMatch(policy.description, searchTerm)
      const payloadTypeMatch = policy.payloadType && isWordMatch(policy.payloadType, searchTerm)
      const keysMatch = policy.keys && policy.keys.some(key =>
        (key.key && isWordMatch(key.key, searchTerm)) ||
        (key.title && isWordMatch(key.title, searchTerm)) ||
        (key.content && isWordMatch(key.content, searchTerm))
      )

      return titleMatch || descriptionMatch || payloadTypeMatch || keysMatch
    })
  }

  // Filter by OS (single selection)
  if (selectedOS) {
    filtered = filtered.filter(policy =>
      policy.supportedOS.includes(selectedOS)
    )
  }

  // Filter by category
  if (selectedCategory) {
    filtered = filtered.filter(policy => {
      if (selectedCategory === 'Declarative') {
        return policy.category.includes('Declarative')
      } else {
        return policy.category === selectedCategory
      }
    })
  }

  // Filter by status (new/deprecated)
  if (statusFilter === 'new') {
    // Include policies that are new at the payload level OR have any new keys
    filtered = filtered.filter(policy =>
      policy.isNew || (policy.keys && policy.keys.some(key => key.isNew))
    )

    // If OS is selected, filter to new items for that OS
    if (selectedOS) {
      filtered = filtered.filter(policy => {
        // Check if the policy itself is new for this OS
        if (policy.isNew && policy.newOSInfo && policy.newOSInfo.includes(selectedOS)) {
          return true
        }
        // Check individual keys
        if (policy.keys) {
          return policy.keys.some(key =>
            key.isNew && key.newOSInfo && key.newOSInfo.includes(selectedOS)
          )
        }
        return false
      })
    }
  } else if (statusFilter === 'deprecated') {
    filtered = filtered.filter(policy => policy.isDeprecated)
  }

  return filtered
}

// Keys within a policy that match the search term, ranked (exact key match first,
// then title, then content) and capped. Used to surface WHY a policy matched
// without returning its full key set.
export function getMatchingKeys(
  policy: PolicySummary,
  searchTerm: string,
  limit = 3
): PolicySummary['keys'] {
  if (!searchTerm || !policy.keys || searchTerm.trim().length === 0) return []

  return policy.keys.filter(key => {
    const keyMatches = key.key && isWordMatch(key.key, searchTerm)
    const titleMatches = key.title && isWordMatch(key.title, searchTerm)
    const contentMatches = key.content && isWordMatch(key.content, searchTerm)

    return keyMatches || titleMatches || contentMatches
  })
  .sort((a, b) => {
    // Prioritize exact key matches, then title matches, then content matches
    const aKeyMatch = a.key && isWordMatch(a.key, searchTerm)
    const bKeyMatch = b.key && isWordMatch(b.key, searchTerm)

    if (aKeyMatch && !bKeyMatch) return -1
    if (!aKeyMatch && bKeyMatch) return 1

    return 0
  })
  .slice(0, limit)
}
