'use client'

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { Search, ExternalLink, Filter, ArrowLeft, ChevronDown, ChevronUp, X, Settings, FileText, Network } from 'lucide-react'
import Link from 'next/link'
import { useSearchParams, useRouter } from 'next/navigation'
import { OS_ICONS, OS_COLORS } from '@/lib/utils'
import type { PolicySummary } from '@/lib/policyTypes'
import { BASE_PATH } from '@/lib/site'
import { filterPolicies as runPolicyFilter, getMatchingKeys } from '@/lib/policyFilter'
import { track } from '@/lib/analytics'

type SortColumn = 'title' | 'category' | 'keyCount' | 'status'
type SortDirection = 'asc' | 'desc'

interface PolicyExplorerClientProps {
  initialPolicies: PolicySummary[]
  availableBranches: string[]
  initialBranch: string
}

export default function PolicyExplorerClient({ initialPolicies, availableBranches: initialBranches, initialBranch }: PolicyExplorerClientProps) {
  const searchParams = useSearchParams()
  const router = useRouter()
  const [policies, setPolicies] = useState<PolicySummary[]>(initialPolicies)
  const [filteredPolicies, setFilteredPolicies] = useState<PolicySummary[]>(initialPolicies)
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedOS, setSelectedOS] = useState<string | null>(null) // Single OS selection
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null)
  const [loading, setLoading] = useState(false) // Server already rendered the initial list — no loading flash
  const [error, setError] = useState<string | null>(null)
  const [selectedBranch, setSelectedBranch] = useState(initialBranch)
  const [availableBranches, setAvailableBranches] = useState<string[]>(initialBranches)

  // Filter panel state
  const [filtersExpanded, setFiltersExpanded] = useState(false)
  const [statusFilter, setStatusFilter] = useState<'all' | 'new' | 'deprecated'>('all')

  // Table sort state (layered on top of filtering; default matches API order)
  const [sortColumn, setSortColumn] = useState<SortColumn>('title')
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc')

  // Restore filter state from URL parameters
  useEffect(() => {
    const urlSearchTerm = searchParams.get('search') || ''
    const urlOS = searchParams.get('os')
    const urlCategory = searchParams.get('category')
    const urlStatus = searchParams.get('status')
    const urlBranch = searchParams.get('branch')
    
    setSearchTerm(urlSearchTerm)
    
    if (urlBranch) {
      setSelectedBranch(urlBranch)
    }
    
    if (urlOS) {
      setSelectedOS(decodeURIComponent(urlOS))
    }
    
    if (urlCategory) {
      setSelectedCategory(decodeURIComponent(urlCategory))
    }
    
    if (urlStatus && ['all', 'new', 'deprecated'].includes(urlStatus)) {
      setStatusFilter(urlStatus as 'all' | 'new' | 'deprecated')
    }
  }, [searchParams])

  // Sync branch selection to URL
  const updateBranchInUrl = useCallback((branch: string) => {
    const params = new URLSearchParams(searchParams.toString())
    if (branch && branch !== 'release') {
      params.set('branch', branch)
    } else {
      params.delete('branch')
    }
    const query = params.toString()
    router.replace(query ? `/?${query}` : '/', { scroll: false })
  }, [searchParams, router])

  const fetchPolicies = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      
      const url = `${BASE_PATH}/api/policies?branch=${selectedBranch}&t=${Date.now()}`
      const response = await fetch(url, { cache: 'no-store' })
      if (!response.ok) {
        throw new Error('Failed to fetch policies')
      }
      const data = await response.json() as { policies: PolicySummary[]; availableBranches: string[] }
      
      setPolicies(data.policies)
      setAvailableBranches(data.availableBranches)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred')
    } finally {
      setLoading(false)
    }
  }, [selectedBranch])

  // The server already rendered the initial branch's policies, so skip the
  // redundant fetch on a warm first load. Still fetch on branch change, and as
  // a fallback when the server handed us an empty list (cold cache).
  const didInitialFetch = useRef(false)
  useEffect(() => {
    if (!didInitialFetch.current && selectedBranch === initialBranch && initialPolicies.length > 0) {
      didInitialFetch.current = true
      return
    }
    fetchPolicies()
  }, [fetchPolicies, selectedBranch, initialBranch, initialPolicies])

  // Version comparison utility - compares semantic versions like "18.1", "26.0"
  // Returns: -1 if v1 < v2, 0 if equal, 1 if v1 > v2
  const compareVersions = useCallback((v1: string, v2: string): number => {
    if (!v1 || v1 === 'n/a') return -1
    if (!v2 || v2 === 'n/a') return 1
    
    const parts1 = v1.split('.').map(p => parseInt(p, 10) || 0)
    const parts2 = v2.split('.').map(p => parseInt(p, 10) || 0)
    
    const maxLength = Math.max(parts1.length, parts2.length)
    
    for (let i = 0; i < maxLength; i++) {
      const p1 = parts1[i] || 0
      const p2 = parts2[i] || 0
      if (p1 < p2) return -1
      if (p1 > p2) return 1
    }
    
    return 0
  }, [])

  const filterPolicies = useCallback(() => {
    // Shared with the agent-facing /api/search endpoint (see src/lib/policyFilter.ts)
    // so the UI and the API filter identically.
    setFilteredPolicies(runPolicyFilter(policies, {
      searchTerm,
      selectedOS,
      selectedCategory,
      statusFilter,
    }))
  }, [policies, searchTerm, selectedOS, selectedCategory, statusFilter])

  useEffect(() => {
    filterPolicies()
  }, [filterPolicies])

  // Report a search once the user stops typing; terms restored from the URL are not re-counted
  const userSearched = useRef(false)
  const lastTrackedSearch = useRef('')
  useEffect(() => {
    const query = searchTerm.trim().toLowerCase()
    if (!userSearched.current || query.length < 2 || query === lastTrackedSearch.current) return
    const timer = setTimeout(() => {
      lastTrackedSearch.current = query
      track('Search', { query: query.slice(0, 60), results: filteredPolicies.length })
    }, 1500)
    return () => clearTimeout(timer)
  }, [searchTerm, filteredPolicies.length])

  const toggleCategory = (category: string) => {
    if (selectedCategory !== category) track('Filter', { type: 'category', value: category })
    setSelectedCategory(prev =>
      prev === category ? null : category
    )
  }

  const getAppleDocsUrl = (title: string) => {
    // Remove all special characters and spaces, keep only alphanumeric characters
    const slug = title.toLowerCase().replace(/[^a-z0-9]/g, '')
    return `https://developer.apple.com/documentation/devicemanagement/${slug}`
  }

  const highlightSearchTerm = (text: string, searchTerm: string) => {
    if (!searchTerm || !text) return text
    
    // Case insensitive exact match highlighting
    const lowerText = text.toLowerCase()
    const lowerSearchTerm = searchTerm.toLowerCase()
    
    if (!lowerText.includes(lowerSearchTerm)) return text
    
    const startIndex = lowerText.indexOf(lowerSearchTerm)
    const endIndex = startIndex + searchTerm.length
    
    return (
      <>
        {text.substring(0, startIndex)}
        <mark className="bg-amber-100 text-slate-900 px-0.5 rounded">
          {text.substring(startIndex, endIndex)}
        </mark>
        {text.substring(endIndex)}
      </>
    )
  }

  // Toggle/select the sort column. Numeric columns default high→low; text A→Z.
  const handleSort = (col: SortColumn) => {
    if (sortColumn === col) {
      setSortDirection(prev => (prev === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortColumn(col)
      setSortDirection(col === 'keyCount' ? 'desc' : 'asc')
    }
  }

  // Sort layered on top of the existing filter pipeline. Never mutates state
  // (copies filteredPolicies); always tie-breaks by title for a stable order.
  const sortedPolicies = useMemo(() => {
    const dir = sortDirection === 'asc' ? 1 : -1
    const statusRank = (p: PolicySummary) => (p.isNew ? 0 : p.isDeprecated ? 1 : 2)
    const isDDM = (p: PolicySummary) => (p.category?.includes('Declarative') ? 1 : 0)
    const byTitle = (a: PolicySummary, b: PolicySummary) =>
      (a.title || '').localeCompare(b.title || '', undefined, { sensitivity: 'base' })

    return [...filteredPolicies].sort((a, b) => {
      let cmp = 0
      switch (sortColumn) {
        case 'keyCount': cmp = (a.keyCount || 0) - (b.keyCount || 0); break
        case 'category': cmp = isDDM(a) - isDDM(b); break
        case 'status': cmp = statusRank(a) - statusRank(b); break
        default: cmp = byTitle(a, b)
      }
      return cmp !== 0 ? cmp * dir : byTitle(a, b)
    })
  }, [filteredPolicies, sortColumn, sortDirection])

  // The exact detail URL the card used — preserves all active filters.
  const detailHref = (policy: PolicySummary) =>
    `/detail?type=${encodeURIComponent(policy.payloadType)}&branch=${encodeURIComponent(selectedBranch)}${searchTerm ? `&search=${encodeURIComponent(searchTerm)}` : ''}${selectedOS ? `&os=${encodeURIComponent(selectedOS)}` : ''}${selectedCategory ? `&category=${encodeURIComponent(selectedCategory)}` : ''}${statusFilter !== 'all' ? `&status=${statusFilter}` : ''}`

  const graphParams = new URLSearchParams()
  if (selectedBranch !== 'release') graphParams.set('branch', selectedBranch)
  if (searchTerm) graphParams.set('search', searchTerm)
  if (selectedOS) graphParams.set('os', selectedOS)
  if (selectedCategory) graphParams.set('category', selectedCategory)
  if (statusFilter !== 'all') graphParams.set('status', statusFilter)

  const typeBadge = (policy: PolicySummary) =>
    policy.category.includes('Declarative') ? (
      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-indigo-50 text-indigo-700 border border-indigo-200">
        DDM
      </span>
    ) : (
      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-600 border border-slate-200">
        MDM
      </span>
    )

  const statusBadge = (policy: PolicySummary) => {
    if (policy.isDeprecated) {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-red-50 text-red-700 border border-red-200">
          Deprecated
        </span>
      )
    }
    if (policy.isNew) {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
          New{policy.newOSInfo ? ` in ${policy.newOSInfo}` : ''}
        </span>
      )
    }
    return <span className="text-slate-300">—</span>
  }

  // Sortable column header rendered as a focusable button with an active-column
  // chevron. Used inside <th>.
  const SortHeader = ({ column, label, align = 'left' }: { column: SortColumn; label: string; align?: 'left' | 'right' }) => (
    <button
      type="button"
      onClick={() => handleSort(column)}
      className={`group inline-flex items-center gap-1 uppercase tracking-wider hover:text-slate-700 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${align === 'right' ? 'flex-row-reverse' : ''}`}
    >
      <span>{label}</span>
      <span className="text-slate-400">
        {sortColumn === column ? (
          sortDirection === 'asc' ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />
        ) : (
          <ChevronDown className="w-3.5 h-3.5 opacity-0 group-hover:opacity-40" />
        )}
      </span>
    </button>
  )

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-10 w-10 border-2 border-slate-200 border-t-indigo-600 mx-auto mb-4"></div>
          <p className="text-slate-500 text-sm">Loading Apple policies…</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center">
        <div className="text-center">
          <p className="text-red-600 mb-4">Error: {error}</p>
          <button
            onClick={() => fetchPolicies()}
            className="px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 transition-colors text-sm font-medium"
          >
            Retry
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-100">
      <div className="container mx-auto px-4 py-8 max-w-6xl">
        {/* Header */}
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
              Apple device management policies
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              {loading ? (
                <span className="inline-flex items-center gap-2">
                  <span className="animate-spin rounded-full h-3.5 w-3.5 border-2 border-slate-200 border-t-slate-500"></span>
                  Loading {selectedBranch} branch…
                </span>
              ) : (
                <>
                  Search and filter all MDM &amp; DDM policies &mdash;{' '}
                  <span className="text-slate-700 font-medium">{policies.length}</span> in the{' '}
                  {selectedBranch} branch
                </>
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link
              href={`/graph${graphParams.size ? `?${graphParams}` : ''}`}
              className="inline-flex items-center gap-2 px-4 py-2 bg-white text-slate-700 border border-slate-300 rounded-md hover:border-indigo-300 hover:text-indigo-700 transition-colors text-sm font-medium"
            >
              <Network className="w-4 h-4" />
              Visual Graph
            </Link>
            <Link
              href={`/report?branch=${encodeURIComponent(selectedBranch)}${selectedOS ? `&os=${encodeURIComponent(selectedOS)}` : ''}`}
              className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 transition-colors text-sm font-medium shrink-0"
              title="New and removed MDM/DDM policy in a specific OS version — export to Markdown, CSV, or PDF"
            >
              <FileText className="w-4 h-4" />
              What&apos;s New &amp; Deprecated
            </Link>
          </div>
        </div>

        {/* Search and Filters */}
        <div className="bg-white rounded-lg border border-slate-300 shadow-sm p-5 mb-6">
          <div className="space-y-4">
            {/* Branch Selection - Dynamic Dropdown */}
            <div className="flex items-center gap-4">
              <label htmlFor="branch-select" className="text-sm font-medium text-slate-700">
                Repository Branch:
              </label>
              <select
                id="branch-select"
                value={selectedBranch}
                onChange={(e) => {
                  const newBranch = e.target.value
                  // Clear existing policies immediately when branch changes
                  setPolicies([])
                  setFilteredPolicies([])
                  setSelectedBranch(newBranch)
                  updateBranchInUrl(newBranch)
                  track('Branch Change', { branch: newBranch, page: 'explorer' })
                }}
                className="px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-indigo-500 focus:border-transparent text-sm"
              >
                {availableBranches.map((branch: string) => (
                  <option key={branch} value={branch}>
                    {branch}
                  </option>
                ))}
              </select>
              {availableBranches.length === 0 && (
                <span className="text-sm text-slate-500">Loading branches...</span>
              )}
            </div>

            {/* Search */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400 w-5 h-5" />
              <input
                type="text"
                placeholder="Search policies, descriptions, or payload types..."
                value={searchTerm}
                onChange={(e) => { userSearched.current = true; setSearchTerm(e.target.value) }}
                className="w-full pl-10 pr-4 py-3 border border-slate-300 rounded-md focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              />
            </div>

            {/* Collapsible Filters Panel */}
            {(() => {
              // Calculate active filters for summary display (order: OS, Type, Status)
              const activeFilters: string[] = []
              if (selectedOS) activeFilters.push(selectedOS)
              if (selectedCategory) activeFilters.push(selectedCategory === 'Configuration Profile' ? 'MDM' : 'DDM')
              if (statusFilter !== 'all') activeFilters.push(statusFilter === 'new' ? 'New' : 'Deprecated')
              
              return (
                <div className="border border-slate-200 rounded-lg">
                  {/* Filter Header - Always visible */}
                  <button
                    onClick={() => setFiltersExpanded(!filtersExpanded)}
                    className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-slate-50 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <Filter className="w-5 h-5 text-slate-500" />
                      <span className="font-medium text-slate-700">Filters</span>
                      {activeFilters.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {activeFilters.map((filter, idx) => (
                            <span
                              key={idx}
                              className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-indigo-50 text-indigo-700 border border-indigo-200"
                            >
                              {filter}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    {filtersExpanded ? (
                      <ChevronUp className="w-5 h-5 text-slate-400" />
                    ) : (
                      <ChevronDown className="w-5 h-5 text-slate-400" />
                    )}
                  </button>

                  {/* Expanded Filter Content */}
                  {filtersExpanded && (
                    <div className="px-4 pb-4 space-y-4 border-t border-slate-200">
                      {/* OS Filter - Single Selection */}
                      <div className="pt-4">
                        <span className="text-sm font-medium text-slate-700 block mb-2">Operating System</span>
                        <div className="flex flex-wrap gap-2">
                          {Object.entries(OS_ICONS).map(([os, Icon]) => (
                            <button
                              key={os}
                              onClick={() => {
                                if (selectedOS !== os) track('Filter', { type: 'os', value: os })
                                setSelectedOS(selectedOS === os ? null : os)
                              }}
                              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors border ${
                                selectedOS === os
                                  ? 'bg-indigo-600 text-white border-indigo-600'
                                  : 'bg-white text-slate-600 border-slate-300 hover:border-slate-400'
                              }`}
                            >
                              <Icon className="w-4 h-4" />
                              <span>{os}</span>
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Policy Type Filter */}
                      <div>
                        <span className="text-sm font-medium text-slate-700 block mb-2">Policy Type</span>
                        <div className="flex flex-wrap gap-2">
                          <button
                            onClick={() => toggleCategory('Configuration Profile')}
                            className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors border ${
                              selectedCategory === 'Configuration Profile'
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-white text-slate-600 border-slate-300 hover:border-slate-400'
                            }`}
                          >
                            <Settings className="w-4 h-4" />
                            <span>MDM</span>
                          </button>
                          <button
                            onClick={() => toggleCategory('Declarative')}
                            className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors border ${
                              selectedCategory === 'Declarative'
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-white text-slate-600 border-slate-300 hover:border-slate-400'
                            }`}
                          >
                            <Settings className="w-4 h-4" />
                            <span>DDM</span>
                          </button>
                        </div>
                      </div>

                      {/* Status Filter */}
                      <div>
                        <span className="text-sm font-medium text-slate-700 block mb-2">Status</span>
                        <div className="flex flex-wrap gap-2">
                          <button
                            onClick={() => setStatusFilter('all')}
                            className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors border ${
                              statusFilter === 'all'
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-white text-slate-600 border-slate-300 hover:border-slate-400'
                            }`}
                          >
                            All
                          </button>
                          <button
                            onClick={() => { if (statusFilter !== 'new') track('Filter', { type: 'status', value: 'new' }); setStatusFilter('new') }}
                            className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors border ${
                              statusFilter === 'new'
                                ? 'bg-emerald-600 text-white border-emerald-600'
                                : 'bg-white text-slate-600 border-slate-300 hover:border-emerald-400'
                            }`}
                          >
                            New
                          </button>
                          <button
                            onClick={() => { if (statusFilter !== 'deprecated') track('Filter', { type: 'status', value: 'deprecated' }); setStatusFilter('deprecated') }}
                            className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors border ${
                              statusFilter === 'deprecated'
                                ? 'bg-red-600 text-white border-red-600'
                                : 'bg-white text-slate-600 border-slate-300 hover:border-red-400'
                            }`}
                          >
                            Deprecated
                          </button>
                        </div>
                      </div>

                      {/* Clear All Filters */}
                      {(activeFilters.length > 0) && (
                        <div className="pt-2 border-t border-slate-200">
                          <button
                            onClick={() => {
                              setStatusFilter('all')
                              setSelectedOS(null)
                              setSelectedCategory(null)
                              // Clear URL parameters
                              router.push('/', { scroll: false })
                            }}
                            className="text-sm text-slate-500 hover:text-slate-700 underline"
                          >
                            Clear all filters
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )
            })()}
          </div>
        </div>

        {/* Results count — filtered subset; the total lives in the hero */}
        <div className="mb-3">
          <p className="text-sm text-slate-500">
            Showing <span className="font-medium text-slate-700">{sortedPolicies.length}</span> of{' '}
            {policies.length} policies
          </p>
        </div>

        {/* Results table — or empty state */}
        {sortedPolicies.length === 0 ? (
          <div className="bg-white rounded-lg border border-slate-300 shadow-sm text-center py-12">
            <div className="text-slate-400 mb-4">
              <Search className="w-12 h-12 mx-auto" />
            </div>
            <h3 className="text-lg font-medium text-slate-600 mb-2">No policies found</h3>
            <p className="text-slate-500">Try adjusting your search or filter criteria</p>
          </div>
        ) : (
          <section className="bg-white rounded-lg border border-slate-300 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50">
                  <tr>
                    <th scope="col" className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                      <SortHeader column="title" label="Name" />
                    </th>
                    <th scope="col" className="hidden sm:table-cell px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider w-24">
                      <SortHeader column="category" label="Type" />
                    </th>
                    <th scope="col" className="hidden md:table-cell px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                      Platforms
                    </th>
                    <th scope="col" className="px-4 py-3 text-right text-xs font-medium text-slate-500 uppercase tracking-wider w-20">
                      <SortHeader column="keyCount" label="Keys" align="right" />
                    </th>
                    <th scope="col" className="hidden lg:table-cell px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider w-32">
                      <SortHeader column="status" label="Status" />
                    </th>
                    <th scope="col" className="hidden sm:table-cell px-4 py-3 text-right text-xs font-medium text-slate-500 uppercase tracking-wider w-12">
                      <span className="sr-only">Docs</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-slate-200">
                  {sortedPolicies.map((policy) => {
                    const matchingKeys = searchTerm && searchTerm.trim().length > 0
                      ? getMatchingKeys(policy, searchTerm)
                      : []
                    return (
                      <React.Fragment key={policy.payloadType}>
                        <tr
                          onClick={() => router.push(detailHref(policy))}
                          className="hover:bg-slate-50 cursor-pointer transition-colors"
                        >
                          {/* Name + payload type (+ inline Type/Status badges on mobile) */}
                          <td className="px-4 py-3 align-top">
                            <Link
                              href={detailHref(policy)}
                              onClick={(e) => e.stopPropagation()}
                              className="font-medium text-slate-900 hover:text-indigo-600 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                              aria-label={`View details for ${policy.title} (${policy.keyCount} settings)`}
                            >
                              {highlightSearchTerm(policy.title || '', searchTerm)}
                            </Link>
                            <div className="mt-0.5 font-mono text-xs text-slate-400 break-all">
                              {highlightSearchTerm(policy.payloadType || '', searchTerm)}
                            </div>
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 sm:hidden">
                              {typeBadge(policy)}
                              {statusBadge(policy)}
                            </div>
                          </td>
                          {/* Type */}
                          <td className="hidden sm:table-cell px-4 py-3 align-top">{typeBadge(policy)}</td>
                          {/* Platforms */}
                          <td className="hidden md:table-cell px-4 py-3 align-top">
                            <div className="flex flex-wrap gap-1">
                              {policy.supportedOS && policy.supportedOS.length > 0 ? (
                                policy.supportedOS.map((os) => {
                                  const Icon = OS_ICONS[os as keyof typeof OS_ICONS]
                                  return (
                                    <span
                                      key={os}
                                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-xs font-medium ${
                                        OS_COLORS[os as keyof typeof OS_COLORS] || 'bg-slate-50 text-slate-600 border-slate-200'
                                      }`}
                                    >
                                      {Icon && <Icon className="w-3 h-3" />}
                                      <span>{os}</span>
                                    </span>
                                  )
                                })
                              ) : (
                                <span className="text-slate-300">—</span>
                              )}
                            </div>
                          </td>
                          {/* Keys (numeric) */}
                          <td className="px-4 py-3 align-top text-right tabular-nums text-slate-600">{policy.keyCount}</td>
                          {/* Status */}
                          <td className="hidden lg:table-cell px-4 py-3 align-top">{statusBadge(policy)}</td>
                          {/* Docs action */}
                          <td className="hidden sm:table-cell px-4 py-3 align-top text-right">
                            <a
                              href={getAppleDocsUrl(policy.title)}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              title="View Apple Documentation"
                              aria-label={`Apple documentation for ${policy.title}`}
                              className="inline-flex text-slate-400 hover:text-slate-900 transition-colors rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                            >
                              <ExternalLink className="w-4 h-4" />
                            </a>
                          </td>
                        </tr>

                        {/* Inline matching keys while searching. colSpan must equal the 6 logical columns. */}
                        {matchingKeys.length > 0 && (
                          <tr className="bg-slate-50/60">
                            <td colSpan={6} className="px-4 pb-3 pt-0">
                              <div className="text-xs text-slate-500">
                                <span className="font-medium">Matching settings:</span>
                                <div className="mt-1 space-y-0.5">
                                  {matchingKeys.map((key, index) => (
                                    <div key={index} className="break-words">
                                      <span className="font-mono text-slate-900 break-all">
                                        {highlightSearchTerm(key.key || '', searchTerm)}
                                      </span>
                                      {key.title && key.title !== key.key && (
                                        <span className="ml-1 text-slate-500">
                                          — {highlightSearchTerm(key.title, searchTerm)}
                                        </span>
                                      )}
                                    </div>
                                  ))}
                                  {matchingKeys.length >= 3 && (
                                    <div className="text-slate-400">+more in detail view</div>
                                  )}
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
