'use client'

import { startTransition, useDeferredValue, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { AppWindow, ArrowDownLeft, ArrowUpRight, Box, Check, ChevronRight, Copy, Eye, EyeOff, Focus, GitBranch, Key, Layers, List, Loader2, Maximize2, Minimize2, Monitor, Network, RefreshCw, RotateCw, Search, Settings, Shield, SlidersHorizontal, X, ZoomIn, ZoomOut } from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import { GRAPH_GROUPS, RELATIONSHIP_LABELS, type GraphGroupId, type GraphPolicy, type PolicyRelationship } from '@/lib/policyGraph'
import type { PolicyGraphSnapshot } from '@/lib/policyGraphData'
import { filterPolicies, getMatchingKeys } from '@/lib/policyFilter'
import { withIndex, type SearchIndex } from '@/lib/policyList'
import { track } from '@/lib/analytics'
import { BASE_PATH } from '@/lib/site'
import type { GraphSceneControls } from './PolicyGraphScene'
import styles from './graph.module.css'

const PolicyGraphScene = dynamic(() => import('./PolicyGraphScene'), {
  ssr: false,
  loading: () => <div className={styles.sceneFallback} role="status"><Loader2 size={22} className={styles.spinner} /><span>Loading 3D view...</span></div>,
})

interface InitialFilters {
  search?: string
  os?: string
  category?: string
  status?: string
  topic?: string
  policy?: string
}

const GROUP_ICONS = { security: Shield, network: Network, accounts: Key, apps: AppWindow, device: Monitor, updates: RefreshCw, management: Settings }

function groupInfo(id: GraphGroupId) {
  return GRAPH_GROUPS.find(group => group.id === id)!
}

function topicStyle(id: GraphGroupId): CSSProperties {
  return { '--topic-color': groupInfo(id).color } as CSSProperties
}

function MarkedText({ text, query }: { text: string; query: string }) {
  const start = query ? text.toLowerCase().indexOf(query.toLowerCase()) : -1
  if (start < 0) return <>{text}</>
  return <>{text.slice(0, start)}<mark>{text.slice(start, start + query.length)}</mark>{text.slice(start + query.length)}</>
}

export default function PolicyGraphClient({ initialSnapshot, initialFilters }: { initialSnapshot: PolicyGraphSnapshot; initialFilters: InitialFilters }) {
  const [snapshot, setSnapshot] = useState(initialSnapshot)
  const [branch, setBranch] = useState(initialSnapshot.branch)
  const [search, setSearch] = useState(initialFilters.search || '')
  const [os, setOS] = useState(['iOS', 'macOS', 'tvOS', 'watchOS', 'visionOS'].includes(initialFilters.os || '') ? initialFilters.os! : '')
  const [category, setCategory] = useState(initialFilters.category === 'Declarative' ? 'Declarative' : initialFilters.category === 'Configuration Profile' ? 'Configuration Profile' : '')
  const [status, setStatus] = useState<'all' | 'new' | 'deprecated'>(initialFilters.status === 'new' || initialFilters.status === 'deprecated' ? initialFilters.status : 'all')
  const [topic, setTopic] = useState<GraphGroupId | ''>(GRAPH_GROUPS.some(group => group.id === initialFilters.topic) ? initialFilters.topic as GraphGroupId : '')
  const [selectedId, setSelectedId] = useState<string | null>(initialFilters.policy || null)
  const [showLinks, setShowLinks] = useState(true)
  const [showSidebar, setShowSidebar] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reload, setReload] = useState(0)
  const [copied, setCopied] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)
  const [orbit, setOrbit] = useState(false)
  const [reducedMotion, setReducedMotion] = useState(false)
  const deferredSearch = useDeferredValue(search.trim())
  const shellRef = useRef<HTMLElement>(null)
  const firstRequest = useRef(true)
  const sceneControls = useRef<GraphSceneControls | null>(null)

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => { setReducedMotion(preference.matches); if (preference.matches) setOrbit(false) }
    update()
    preference.addEventListener('change', update)
    return () => preference.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    if (firstRequest.current) {
      firstRequest.current = false
      if (initialSnapshot.ready) return
    }
    const controller = new AbortController()
    setLoading(true)
    setError(null)
    fetch(`${BASE_PATH}/api/policy-graph?branch=${encodeURIComponent(branch)}`, { signal: controller.signal, cache: 'no-store' })
      .then(async response => {
        if (!response.ok) throw new Error('The graph could not be loaded. Please try again.')
        const next: PolicyGraphSnapshot = await response.json()
        if (!Array.isArray(next.policies) || !Array.isArray(next.relationships)) throw new Error('The graph response was incomplete. Please try again.')
        if (!next.ready) throw new Error('Policy data is still warming up. Please retry shortly.')
        startTransition(() => { setSnapshot(next); setBranch(next.branch) })
      })
      .catch(reason => { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'Unable to load the graph.') })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [branch, reload, initialSnapshot.ready])

  // The page arrives without the text of settings. Fetch it the first time there's something to search for.
  const needsIndex = !!deferredSearch && snapshot === initialSnapshot && snapshot.ready
  useEffect(() => {
    if (!needsIndex) return
    const controller = new AbortController()
    fetch(`${BASE_PATH}/api/search-index?branch=${encodeURIComponent(initialSnapshot.branch)}`, { signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error()
        const index: SearchIndex = await response.json()
        setSnapshot(current => (current === initialSnapshot ? { ...current, policies: withIndex(current.policies, index) } : current))
      })
      .catch(() => { if (!controller.signal.aborted) setError('Settings could not be loaded, so only policy names are searched.') })
    return () => controller.abort()
  }, [needsIndex, initialSnapshot, reload])

  useEffect(() => {
    const timer = setTimeout(() => {
      const params = new URLSearchParams()
      if (branch !== 'release') params.set('branch', branch)
      if (search.trim()) params.set('search', search.trim())
      if (os) params.set('os', os)
      if (category) params.set('category', category)
      if (status !== 'all') params.set('status', status)
      if (topic) params.set('topic', topic)
      if (selectedId) params.set('policy', selectedId)
      const query = params.toString()
      window.history.replaceState(window.history.state, '', `${BASE_PATH}/graph${query ? `?${query}` : ''}`)
    }, 200)
    return () => clearTimeout(timer)
  }, [branch, search, os, category, status, topic, selectedId])

  useEffect(() => {
    const onFullscreen = () => setFullscreen(document.fullscreenElement === shellRef.current)
    document.addEventListener('fullscreenchange', onFullscreen)
    return () => document.removeEventListener('fullscreenchange', onFullscreen)
  }, [])

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 1800)
    return () => clearTimeout(timer)
  }, [copied])

  const platformPolicies = useMemo(() => filterPolicies(snapshot.policies, { selectedOS: os || null, selectedCategory: category || null, statusFilter: status }) as GraphPolicy[], [snapshot.policies, os, category, status])
  const basePolicies = useMemo(() => platformPolicies.filter(policy => !topic || policy.group === topic), [platformPolicies, topic])
  const matches = useMemo(() => filterPolicies(basePolicies, { searchTerm: deferredSearch }) as GraphPolicy[], [basePolicies, deferredSearch])
  const baseIds = useMemo(() => new Set(basePolicies.map(policy => policy.payloadType)), [basePolicies])
  const matchIds = useMemo(() => new Set(matches.map(policy => policy.payloadType)), [matches])
  const selected = snapshot.policies.find(policy => policy.payloadType === selectedId)
  const selectedRelations = useMemo(() => snapshot.relationships.filter(edge => edge.source === selectedId || edge.target === selectedId), [snapshot.relationships, selectedId])
  const visibleRelationships = useMemo(() => snapshot.relationships.filter(edge => baseIds.has(edge.source) && baseIds.has(edge.target)), [snapshot.relationships, baseIds])
  const counts = useMemo(() => Object.fromEntries(GRAPH_GROUPS.map(group => [group.id, platformPolicies.filter(policy => policy.group === group.id).length])), [platformPolicies])

  useEffect(() => {
    if (selectedId && !baseIds.has(selectedId)) setSelectedId(null)
  }, [selectedId, baseIds])

  // Report a graph search once the user stops typing; the term loaded from the URL is not counted
  const lastTrackedSearch = useRef((initialFilters.search || '').trim().toLowerCase())
  useEffect(() => {
    const query = deferredSearch.toLowerCase()
    if (query.length < 2 || query === lastTrackedSearch.current) return
    const timer = setTimeout(() => {
      lastTrackedSearch.current = query
      track('Graph Search', { query: query.slice(0, 60), results: matches.length })
    }, 1500)
    return () => clearTimeout(timer)
  }, [deferredSearch, matches.length])

  const selectPolicy = (id: string) => {
    if (id !== selectedId) track('Graph Policy Select', { policy: id })
    setSelectedId(id)
    setShowSidebar(false)
    setCopied(false)
    setOrbit(false)
  }

  const detailHref = (policy: GraphPolicy) => {
    const params = new URLSearchParams({ type: policy.payloadType, branch: snapshot.branch, view: 'graph' })
    if (search.trim()) params.set('search', search.trim())
    if (os) params.set('os', os)
    if (category) params.set('category', category)
    if (status !== 'all') params.set('status', status)
    return `/detail?${params}`
  }

  const listParams = new URLSearchParams()
  if (branch !== 'release') listParams.set('branch', branch)
  if (search.trim()) listParams.set('search', search.trim())
  if (os) listParams.set('os', os)
  if (category) listParams.set('category', category)
  if (status !== 'all') listParams.set('status', status)
  const listHref = `/${listParams.size ? `?${listParams}` : ''}`
  const resetFilters = () => { setSearch(''); setOS(''); setCategory(''); setStatus('all'); setTopic(''); setSelectedId(null) }
  const copyIdentifier = async () => {
    if (!selected) return
    try { await navigator.clipboard.writeText(selected.identifier ?? selected.payloadType); setCopied(true); track('Copy Identifier', { policy: selected.payloadType, page: 'graph' }) } catch { setError('Clipboard access is unavailable. The policy identifier can be selected below.') }
  }
  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await shellRef.current?.requestFullscreen()
    } catch { setError('Fullscreen is not available in this browser.') }
  }

  return (
    <section ref={shellRef} className={styles.shell} aria-label="Visual policy graph" onKeyDown={event => { if (event.key === 'Escape') { setSelectedId(null); setShowSidebar(false) } }}>
      <div className={styles.topbar}>
        <div className={styles.heading}><Network size={23} strokeWidth={1.5} /><h1>Policy graph</h1><span className={styles.total}>{snapshot.policies.length} policies</span></div>
        <nav className={styles.viewSwitch} aria-label="Explorer view"><Link href={listHref}><List size={15} />List</Link><span aria-current="page"><Network size={15} />Graph</span></nav>
      </div>

      <div className={styles.toolbar}>
        <button className={`${styles.iconButton} ${styles.mobileBrowse}`} type="button" title="Browse topics and policies" aria-label="Browse topics and policies" aria-expanded={showSidebar} onClick={() => setShowSidebar(value => !value)}><SlidersHorizontal size={18} /></button>
        <div className={styles.searchField}><Search size={17} /><input aria-label="Search graph policies and settings" placeholder="Search policies or settings..." value={search} onChange={event => setSearch(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && matches.length) selectPolicy(matches[0].payloadType) }} />{search && <button type="button" aria-label="Clear search" title="Clear search" onClick={() => setSearch('')}><X size={15} /></button>}</div>
        <label className={styles.selectField}><span>Source</span><select aria-label="Repository branch" value={branch} onChange={event => { setSelectedId(null); setBranch(event.target.value); track('Branch Change', { branch: event.target.value, page: 'graph' }) }}>{snapshot.availableBranches.map(value => <option key={value} value={value}>{value === 'release' ? 'Release' : value.replace('seed_OS_', 'Beta OS ').replace(/_/g, '.')}</option>)}</select></label>
        <label className={styles.selectField}><span>Platform</span><select aria-label="Platform" value={os} onChange={event => setOS(event.target.value)}><option value="">All platforms</option>{['iOS', 'macOS', 'tvOS', 'watchOS', 'visionOS'].map(value => <option key={value}>{value}</option>)}</select></label>
        <label className={styles.selectField}><span>Type</span><select aria-label="Policy type" value={category} onChange={event => setCategory(event.target.value)}><option value="">MDM + DDM</option><option value="Configuration Profile">MDM</option><option value="Declarative">DDM</option></select></label>
        <label className={styles.selectField}><span>Status</span><select aria-label="Policy status" value={status} onChange={event => setStatus(event.target.value as typeof status)}><option value="all">All statuses</option><option value="new">New</option><option value="deprecated">Deprecated</option></select></label>
        {(os || category || status !== 'all' || topic) && <button className={styles.iconButton} type="button" title="Clear all filters" aria-label="Clear all filters" onClick={resetFilters}><X size={17} /></button>}
      </div>

      {error && <div className={styles.errorBanner} role="alert"><span>{error}</span><button type="button" onClick={() => setReload(value => value + 1)}><RefreshCw size={14} />Retry</button><button type="button" aria-label="Dismiss error" onClick={() => setError(null)}><X size={15} /></button></div>}
      {snapshot.ready && snapshot.sourceCount < snapshot.policies.length && <div className={styles.warningBanner} role="status">Relationships are incomplete: {snapshot.sourceCount} of {snapshot.policies.length} policy sources available.</div>}

      <div className={styles.body} aria-busy={loading}>
        <aside className={`${styles.sidebar} ${showSidebar ? styles.sidebarOpen : ''}`} aria-label="Policy index">
          <div className={styles.sidebarHeading}><span>Browse topics</span><button className={`${styles.iconButton} ${styles.mobileBrowse}`} type="button" aria-label="Close policy index" onClick={() => setShowSidebar(false)}><X size={17} /></button></div>
          <div className={styles.topicList}>
            <button type="button" className={!topic ? styles.activeTopic : ''} aria-pressed={!topic} onClick={() => { setTopic(''); setSelectedId(null) }}><Layers size={15} /><span>All policies</span><small>{platformPolicies.length}</small></button>
            {GRAPH_GROUPS.map(group => { const Icon = GROUP_ICONS[group.id]; return <button key={group.id} type="button" style={topicStyle(group.id)} className={topic === group.id ? styles.activeTopic : ''} aria-pressed={topic === group.id} disabled={!counts[group.id]} title="Browsing group, not an Apple-declared dependency" onClick={() => { setTopic(group.id); setSelectedId(null); setShowSidebar(false) }}><Icon size={15} /><span>{group.label}</span><small>{counts[group.id]}</small></button> })}
          </div>
          <div className={styles.resultsHeading}><span>{deferredSearch ? 'Search results' : 'Policy index'}</span><span aria-live="polite" aria-atomic="true">{matches.length}</span></div>
          <div className={styles.resultList}>
            {matches.map(policy => { const matchedKey = deferredSearch ? getMatchingKeys(policy, deferredSearch, 1)[0] : null; return <button key={policy.payloadType} type="button" className={selectedId === policy.payloadType ? styles.activeResult : ''} aria-pressed={selectedId === policy.payloadType} onClick={() => selectPolicy(policy.payloadType)}><span className={styles.resultDot} style={topicStyle(policy.group)} /><span><strong><MarkedText text={policy.title.replace(/:/g, ': ')} query={deferredSearch} /></strong><small>{matchedKey ? <MarkedText text={matchedKey.key} query={deferredSearch} /> : policy.category.includes('Declarative') ? 'DDM' : 'MDM'}</small></span><ChevronRight size={13} /></button> })}
            {!matches.length && <div className={styles.emptyIndex}><Search size={22} /><strong>No matching policies</strong><button type="button" onClick={resetFilters}>Clear filters</button></div>}
          </div>
          <div className={styles.sidebarFooter}><GitBranch size={13} /><span>{snapshot.branch}</span><span title="Apple device-management repository">Apple source</span></div>
        </aside>

        <div className={`${styles.canvas} ${selected ? styles.canvasSelected : ''}`}>
          <PolicyGraphScene policies={snapshot.policies} relationships={snapshot.relationships} visibleIds={baseIds} matchIds={matchIds} selectedId={selectedId} search={deferredSearch} showLinks={showLinks} orbit={orbit} onSelect={id => { if (id) selectPolicy(id); else setSelectedId(null) }} onTopic={id => { setTopic(id); setSelectedId(null) }} onOrbitStop={() => setOrbit(false)} controlsRef={sceneControls} listHref={listHref} />

          <div className={styles.canvasSummary}><Box size={13} /><span>3D</span><span className={styles.summarySeparator} /><span>{deferredSearch ? `${matches.length} ${matches.length === 1 ? 'match' : 'matches'}` : `${basePolicies.length} policies`}</span><span className={styles.summarySeparator} /><span>{visibleRelationships.length} documented links</span>{topic && <button type="button" title="Show all topics" aria-label="Show all topics" onClick={() => setTopic('')}><X size={13} /></button>}</div>

          {(!snapshot.ready || loading) && <div className={styles.loadingOverlay} role="status"><Loader2 size={25} className={styles.spinner} /><strong>{loading ? `Loading ${branch.replace(/_/g, ' ')}...` : 'Policy graph is warming up'}</strong>{!loading && <button className={styles.primaryButton} type="button" onClick={() => setReload(value => value + 1)}><RefreshCw size={15} />Retry</button>}</div>}
          {snapshot.ready && !loading && !basePolicies.length && <div className={styles.canvasEmpty}><Search size={28} /><strong>No policies for these filters</strong><button className={styles.primaryButton} type="button" onClick={resetFilters}>Clear filters</button></div>}
          {snapshot.ready && !loading && !!basePolicies.length && deferredSearch && !matches.length && <div className={styles.noMatches} role="status">No matches for &quot;{deferredSearch}&quot;<button type="button" onClick={() => setSearch('')}>Clear search</button></div>}

          <div className={styles.canvasControls} aria-label="Graph controls">
            <button type="button" title="Zoom out" aria-label="Zoom out" onClick={() => sceneControls.current?.zoom(0.8)}><ZoomOut size={17} /></button><button type="button" title="Zoom in" aria-label="Zoom in" onClick={() => sceneControls.current?.zoom(1.25)}><ZoomIn size={17} /></button><span className={styles.controlDivider} /><button type="button" title="Reset camera and fit policies" aria-label="Reset camera and fit policies" onClick={() => { setSelectedId(null); setOrbit(false); sceneControls.current?.fit() }}><Focus size={18} /></button><button type="button" disabled={reducedMotion || !!selectedId} title={reducedMotion ? 'Orbit disabled with reduced motion' : orbit ? 'Stop orbit' : 'Start orbit'} aria-label={orbit ? 'Stop orbit' : 'Start orbit'} aria-pressed={orbit} onClick={() => setOrbit(value => !value)}><RotateCw size={17} /></button><button type="button" title={showLinks ? 'Hide documented links' : 'Show documented links'} aria-label={showLinks ? 'Hide documented links' : 'Show documented links'} aria-pressed={showLinks} onClick={() => setShowLinks(value => !value)}>{showLinks ? <Eye size={17} /> : <EyeOff size={17} />}</button><button type="button" title={fullscreen ? 'Exit fullscreen' : 'Fullscreen graph'} aria-label={fullscreen ? 'Exit fullscreen' : 'Fullscreen graph'} onClick={toggleFullscreen}>{fullscreen ? <Minimize2 size={17} /> : <Maximize2 size={17} />}</button>
          </div>

          {selected && <aside className={styles.inspector} aria-label={`Policy details: ${selected.title}`}>
            <div className={styles.inspectorTop}><span style={topicStyle(selected.group)}><span className={styles.resultDot} />{groupInfo(selected.group).label}</span><button className={styles.iconButton} type="button" aria-label="Close policy details" title="Close policy details" onClick={() => setSelectedId(null)}><X size={18} /></button></div>
            <div className={styles.inspectorScroll}>
              <h2>{selected.title.replace(/:/g, ': ')}</h2>
              <div className={styles.identifier}><code>{selected.identifier ?? selected.payloadType}</code><button type="button" title={copied ? 'Copied' : 'Copy policy identifier'} aria-label={copied ? 'Copied policy identifier' : 'Copy policy identifier'} onClick={copyIdentifier}>{copied ? <Check size={14} /> : <Copy size={14} />}</button></div>
              <div className={styles.policyDescription}><ReactMarkdown>{selected.description}</ReactMarkdown></div>
              <div className={styles.policyFacts}><div><span>Type</span><strong>{selected.category.includes('Declarative') ? 'DDM' : 'MDM'}</strong></div><div><span>Settings</span><strong>{selected.settingCount ?? selected.keyCount}</strong></div><div><span>Connected policies</span><strong>{selected.connections}</strong></div></div>
              <div className={styles.availability}><h3>Platform availability</h3>{selected.supportedOS.map(platform => <div key={platform}><span>{platform}</span><span>{selected.payloadIntroduced?.[platform] ? `${selected.payloadIntroduced[platform]}+` : 'See reference'}{selected.payloadDeprecated?.[platform] && <small>Deprecated {selected.payloadDeprecated[platform]}</small>}</span></div>)}</div>
              {deferredSearch && getMatchingKeys(selected, deferredSearch).length > 0 && <div className={styles.matchingSettings}><h3>Matching settings</h3>{getMatchingKeys(selected, deferredSearch).map(key => <details key={key.key}><summary><ChevronRight size={14} /><code><MarkedText text={key.key} query={deferredSearch} /></code></summary><div className={styles.markdown}><ReactMarkdown>{key.content || 'No description in the source.'}</ReactMarkdown></div></details>)}</div>}
              <div className={styles.relationships}><h3>Documented relationships <span>{selectedRelations.length}</span></h3>{selectedRelations.length ? selectedRelations.map(relation => <RelationshipRow key={relation.id} relation={relation} selectedId={selected.payloadType} policies={snapshot.policies} canSelect={baseIds} onSelect={selectPolicy} />) : <p className={styles.emptyRelations}>No documented policy links in this snapshot.</p>}</div>
            </div>
            <div className={styles.inspectorActions}><Link className={styles.primaryButton} href={detailHref(selected)}>Open policy reference<ArrowUpRight size={16} /></Link></div>
          </aside>}
        </div>
      </div>
    </section>
  )
}

function RelationshipRow({ relation, selectedId, policies, canSelect, onSelect }: { relation: PolicyRelationship; selectedId: string; policies: GraphPolicy[]; canSelect: Set<string>; onSelect: (id: string) => void }) {
  const targetId = relation.source === selectedId ? relation.target : relation.source
  const policy = policies.find(candidate => candidate.payloadType === targetId)
  if (!policy) return null
  const outgoing = relation.source === selectedId
  return <div className={styles.relationshipRow}><span className={styles.relationshipKind}>{relation.kind === 'status' ? <GitBranch size={12} /> : outgoing ? <ArrowUpRight size={12} /> : <ArrowDownLeft size={12} />}{relation.kind === 'asset' && !outgoing ? 'Accepted by' : relation.kind === 'reference' && !outgoing ? 'Referenced by Apple documentation' : RELATIONSHIP_LABELS[relation.kind]}</span><button type="button" disabled={!canSelect.has(targetId)} title={!canSelect.has(targetId) ? 'Outside the current platform, type, or topic filters' : `Focus ${policy.title}`} onClick={() => onSelect(targetId)}><span className={styles.resultDot} style={topicStyle(policy.group)} /><strong>{policy.title.replace(/:/g, ': ')}</strong><ChevronRight size={14} /></button><code>{relation.evidence.join(', ')}</code></div>
}