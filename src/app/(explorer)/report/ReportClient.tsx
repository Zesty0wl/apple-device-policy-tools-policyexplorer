'use client'

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import Link from 'next/link'
import { useSearchParams, useRouter } from 'next/navigation'
import {
  ArrowLeft,
  ExternalLink,
  Download,
  Printer,
  Sparkles,
  AlertTriangle,
  Loader2,
} from 'lucide-react'
import { OS_ICONS, OS_COLORS, SUPPORTED_OS, compareVersions } from '@/lib/utils'
import { track } from '@/lib/analytics'
import { BASE_PATH } from '@/lib/site'
import type { PolicySummary } from '@/lib/policyTypes'

type ReportType = 'new' | 'deprecated'

interface ChangedKey {
  key: string
  title: string
}

interface ReportRow {
  title: string
  payloadType: string
  category: string
  supportedOS: string[]
  fileUrl?: string
  appleDocsUrl: string
  changedKeys: ChangedKey[]
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function getAppleDocsUrl(title: string): string {
  const slug = title.toLowerCase().replace(/[^a-z0-9]/g, '')
  return `https://developer.apple.com/documentation/devicemanagement/${slug}`
}

const REPORT_LABELS: Record<ReportType, {
  verb: string
  payloadsHeading: string
  keysHeading: string
  keysColumn: string
  emptyState: string
}> = {
  new: {
    verb: 'New',
    payloadsHeading: 'Entirely new payloads',
    keysHeading: 'Existing payloads with new keys',
    keysColumn: 'New keys',
    emptyState: 'No new payloads or keys were introduced',
  },
  deprecated: {
    verb: 'Deprecated',
    payloadsHeading: 'Deprecated payloads',
    keysHeading: 'Payloads with deprecated keys',
    keysColumn: 'Deprecated keys',
    emptyState: 'No payloads or keys were deprecated',
  },
}

function sortVersionsDesc(versions: string[]): string[] {
  return Array.from(new Set(versions)).sort((a, b) => compareVersions(b, a))
}

function triggerDownload(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

function csvEscape(value: string): string {
  // Wrap in quotes and escape embedded quotes if the value contains a comma,
  // quote, or newline.
  if (/[",\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`
  }
  return value
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------
interface ReportClientProps {
  initialPolicies: PolicySummary[]
  availableBranches: string[]
  initialBranch: string
}

export default function ReportClient({ initialPolicies, availableBranches: initialBranches, initialBranch }: ReportClientProps) {
  const searchParams = useSearchParams()
  const router = useRouter()

  const [policies, setPolicies] = useState<PolicySummary[]>(initialPolicies)
  const [availableBranches, setAvailableBranches] = useState<string[]>(initialBranches)
  const [loading, setLoading] = useState(false) // Server rendered the initial data — no loading flash
  const [error, setError] = useState<string | null>(null)

  const [branch, setBranch] = useState(searchParams.get('branch') || initialBranch)
  const [reportType, setReportType] = useState<ReportType>(
    searchParams.get('type') === 'deprecated' ? 'deprecated' : 'new'
  )
  const [os, setOs] = useState<string | null>(searchParams.get('os'))
  const [version, setVersion] = useState<string | null>(searchParams.get('version'))

  // Fetch policies for the selected branch
  const fetchPolicies = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const response = await fetch(`${BASE_PATH}/api/policies?branch=${encodeURIComponent(branch)}&t=${Date.now()}`, {
        cache: 'no-store',
      })
      if (!response.ok) throw new Error('Failed to fetch policies')
      const data = await response.json() as { policies?: PolicySummary[]; availableBranches?: string[] }
      setPolicies(Array.isArray(data.policies) ? data.policies : [])
      if (Array.isArray(data.availableBranches) && data.availableBranches.length > 0) {
        setAvailableBranches(data.availableBranches)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred')
      setPolicies([])
    } finally {
      setLoading(false)
    }
  }, [branch])

  // Skip the redundant fetch on a warm first load (server already rendered the
  // initial branch). Still fetch on branch change and as a cold-cache fallback.
  const didInitialFetch = useRef(false)
  useEffect(() => {
    if (!didInitialFetch.current && branch === initialBranch && initialPolicies.length > 0) {
      didInitialFetch.current = true
      return
    }
    fetchPolicies()
  }, [fetchPolicies, branch, initialBranch, initialPolicies])

  // Which version field applies for the current report type
  const getPayloadVersion = useCallback(
    (p: PolicySummary, osName: string): string | undefined =>
      reportType === 'new' ? p.payloadIntroduced?.[osName] : p.payloadDeprecated?.[osName],
    [reportType]
  )
  const getKeyVersion = useCallback(
    (k: PolicySummary['keys'][number], osName: string): string | undefined =>
      reportType === 'new' ? k.introduced?.[osName] : k.deprecated?.[osName],
    [reportType]
  )

  // OSes that have at least one matching version for the current report type
  const availableOS = useMemo(() => {
    const present = new Set<string>()
    for (const p of policies) {
      for (const osName of SUPPORTED_OS) {
        if (getPayloadVersion(p, osName)) present.add(osName)
        else if (p.keys?.some(k => getKeyVersion(k, osName))) present.add(osName)
      }
    }
    return SUPPORTED_OS.filter(o => present.has(o))
  }, [policies, getPayloadVersion, getKeyVersion])

  // Versions available for the selected OS (descending)
  const availableVersions = useMemo(() => {
    if (!os) return []
    const versions: string[] = []
    for (const p of policies) {
      const pv = getPayloadVersion(p, os)
      if (pv) versions.push(pv)
      for (const k of p.keys || []) {
        const kv = getKeyVersion(k, os)
        if (kv) versions.push(kv)
      }
    }
    return sortVersionsDesc(versions)
  }, [policies, os, getPayloadVersion, getKeyVersion])

  // Ensure a valid OS is selected once data is available
  useEffect(() => {
    if (availableOS.length === 0) return
    if (!os || !(availableOS as readonly string[]).includes(os)) {
      setOs(availableOS.includes('iOS') ? 'iOS' : availableOS[0])
    }
  }, [availableOS, os])

  // Ensure a valid version is selected for the chosen OS
  useEffect(() => {
    if (availableVersions.length === 0) {
      if (version !== null) setVersion(null)
      return
    }
    if (!version || !availableVersions.includes(version)) {
      setVersion(availableVersions[0])
    }
  }, [availableVersions, version])

  // Keep the URL in sync for shareable reports
  useEffect(() => {
    const params = new URLSearchParams()
    if (branch && branch !== 'release') params.set('branch', branch)
    if (reportType !== 'new') params.set('type', reportType)
    if (os) params.set('os', os)
    if (version) params.set('version', version)
    const query = params.toString()
    router.replace(`/report${query ? `?${query}` : ''}`, { scroll: false })
  }, [branch, reportType, os, version, router])

  // Compute the report rows
  const { newPayloadRows, changedKeyRows } = useMemo(() => {
    const newPayloadRows: ReportRow[] = []
    const changedKeyRows: ReportRow[] = []

    if (!os || !version) return { newPayloadRows, changedKeyRows }

    const matches = (v?: string) => !!v && compareVersions(v, version) === 0

    for (const p of policies) {
      const payloadMatches = matches(getPayloadVersion(p, os))

      if (payloadMatches) {
        // Entire payload is new/deprecated in this version — no need to also
        // enumerate its keys (they all ship/retire together).
        newPayloadRows.push({
          title: p.title,
          payloadType: p.payloadType,
          category: p.category,
          supportedOS: p.supportedOS,
          fileUrl: p.fileUrl,
          appleDocsUrl: getAppleDocsUrl(p.title),
          changedKeys: [],
        })
        continue
      }

      const changedKeys: ChangedKey[] = (p.keys || [])
        .filter(k => matches(getKeyVersion(k, os)))
        .map(k => ({ key: k.key, title: k.title }))

      if (changedKeys.length > 0) {
        changedKeyRows.push({
          title: p.title,
          payloadType: p.payloadType,
          category: p.category,
          supportedOS: p.supportedOS,
          fileUrl: p.fileUrl,
          appleDocsUrl: getAppleDocsUrl(p.title),
          changedKeys,
        })
      }
    }

    newPayloadRows.sort((a, b) => a.title.localeCompare(b.title))
    changedKeyRows.sort((a, b) => a.title.localeCompare(b.title))
    return { newPayloadRows, changedKeyRows }
  }, [policies, os, version, getPayloadVersion, getKeyVersion])

  const labels = REPORT_LABELS[reportType]
  const showAppleDocs = branch === 'release'
  const hasResults = newPayloadRows.length > 0 || changedKeyRows.length > 0
  const reportTitle = os && version ? `${labels.verb} in ${os} ${version}` : `${labels.verb} report`
  const generatedOn = useMemo(
    () => new Date().toLocaleDateString('en-GB', { year: 'numeric', month: 'long', day: 'numeric' }),
    // Recompute label when the report parameters change so an exported/printed
    // report reflects the moment it was produced.
    [branch, os, version, reportType]
  )

  // -------------------------------------------------------------------------
  // Exports
  // -------------------------------------------------------------------------
  const buildMarkdown = useCallback((): string => {
    const lines: string[] = []
    lines.push(`# ${reportTitle}`)
    lines.push('')
    lines.push(`**Branch:** \`${branch}\`  `)
    lines.push(`**Generated:** ${generatedOn}  `)
    lines.push(`**Source:** Apple device-management repository`)
    lines.push('')

    if (newPayloadRows.length > 0) {
      lines.push(`## ${labels.payloadsHeading} (${newPayloadRows.length})`)
      lines.push('')
      const docCol = showAppleDocs ? ' | Apple Docs' : ''
      const docSep = showAppleDocs ? ' | ---' : ''
      lines.push(`| Payload | Type | Category | Platforms | YAML${docCol} |`)
      lines.push(`| --- | --- | --- | --- | ---${docSep} |`)
      for (const r of newPayloadRows) {
        const yaml = r.fileUrl ? `[YAML](${r.fileUrl})` : '—'
        const docs = showAppleDocs ? ` | [Docs](${r.appleDocsUrl})` : ''
        lines.push(
          `| ${r.title} | \`${r.payloadType}\` | ${r.category} | ${r.supportedOS.join(', ')} | ${yaml}${docs} |`
        )
      }
      lines.push('')
    }

    if (changedKeyRows.length > 0) {
      lines.push(`## ${labels.keysHeading} (${changedKeyRows.length})`)
      lines.push('')
      const docCol = showAppleDocs ? ' | Apple Docs' : ''
      const docSep = showAppleDocs ? ' | ---' : ''
      lines.push(`| Payload | Type | ${labels.keysColumn} | YAML${docCol} |`)
      lines.push(`| --- | --- | --- | ---${docSep} |`)
      for (const r of changedKeyRows) {
        const yaml = r.fileUrl ? `[YAML](${r.fileUrl})` : '—'
        const docs = showAppleDocs ? ` | [Docs](${r.appleDocsUrl})` : ''
        const keys = r.changedKeys.map(k => `\`${k.key}\``).join(', ')
        lines.push(`| ${r.title} | \`${r.payloadType}\` | ${keys} | ${yaml}${docs} |`)
      }
      lines.push('')
    }

    if (!hasResults) {
      lines.push(`_${labels.emptyState} in ${os} ${version}._`)
    }

    return lines.join('\n')
  }, [
    reportTitle, branch, generatedOn, newPayloadRows, changedKeyRows,
    labels, showAppleDocs, hasResults, os, version,
  ])

  const buildCsv = useCallback((): string => {
    const rows: string[] = []
    rows.push(
      ['Section', 'Payload Title', 'Payload Type', 'Category', 'Platforms', labels.keysColumn, 'YAML URL', 'Apple Docs URL']
        .map(csvEscape)
        .join(',')
    )
    for (const r of newPayloadRows) {
      rows.push([
        labels.payloadsHeading,
        r.title,
        r.payloadType,
        r.category,
        r.supportedOS.join(' '),
        '',
        r.fileUrl || '',
        showAppleDocs ? r.appleDocsUrl : '',
      ].map(csvEscape).join(','))
    }
    for (const r of changedKeyRows) {
      rows.push([
        labels.keysHeading,
        r.title,
        r.payloadType,
        r.category,
        r.supportedOS.join(' '),
        r.changedKeys.map(k => k.key).join(' '),
        r.fileUrl || '',
        showAppleDocs ? r.appleDocsUrl : '',
      ].map(csvEscape).join(','))
    }
    return rows.join('\n')
  }, [newPayloadRows, changedKeyRows, labels, showAppleDocs])

  const fileStem = useMemo(() => {
    const safeOs = (os || 'os').toLowerCase()
    const safeVersion = (version || '').replace(/[^0-9.]/g, '')
    return `${reportType}-${safeOs}-${safeVersion}-${branch}`.replace(/[^a-z0-9.\-_]/gi, '-')
  }, [reportType, os, version, branch])

  const trackExport = (format: string) =>
    track('Report Export', { format, report: reportType, os: os || 'none', version: version || 'none', branch })
  const handleExportMarkdown = () => {
    trackExport('markdown')
    triggerDownload(`${fileStem}.md`, buildMarkdown(), 'text/markdown;charset=utf-8')
  }
  const handleExportCsv = () => {
    trackExport('csv')
    triggerDownload(`${fileStem}.csv`, buildCsv(), 'text/csv;charset=utf-8')
  }
  const handlePrint = () => {
    trackExport('print')
    window.print()
  }

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------
  // Static class strings (Tailwind's JIT cannot detect interpolated names).
  const accent = reportType === 'new'
    ? { icon: 'text-emerald-600' }
    : { icon: 'text-red-600' }

  return (
    <div className="min-h-screen bg-slate-100">
      <div className="container mx-auto px-4 py-8 max-w-6xl">
        {/* Back link */}
        <div className="mb-6 no-print">
          <Link
            href={`/${branch !== 'release' ? `?branch=${encodeURIComponent(branch)}` : ''}`}
            className="inline-flex items-center text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors"
          >
            <ArrowLeft className="w-4 h-4 mr-1.5" />
            Back to Explorer
          </Link>
        </div>

        {/* Controls */}
        <div className="bg-white rounded-lg border border-slate-300 shadow-sm p-6 mb-8 no-print">
          <h1 className="text-2xl font-bold text-slate-900 mb-1">What&apos;s New &amp; Deprecated</h1>
          <p className="text-slate-600 mb-6">
            See exactly which payloads and keys are{' '}
            <span className="font-semibold">{reportType === 'new' ? 'new' : 'deprecated'}</span> in a specific OS
            version, so you can prepare your device management configuration before rollout.
          </p>

          <div className="space-y-5">
            {/* Report type */}
            <div>
              <span className="text-sm font-medium text-slate-700 block mb-2">Report</span>
              <div className="flex flex-wrap gap-2">
                {(['new', 'deprecated'] as ReportType[]).map(t => (
                  <button
                    key={t}
                    onClick={() => setReportType(t)}
                    className={`px-4 py-2 rounded-md text-sm font-medium transition-colors border ${
                      reportType === t
                        ? t === 'new'
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-red-600 text-white border-red-600'
                        : 'bg-white text-slate-600 border-slate-300 hover:border-slate-400'
                    }`}
                  >
                    {t === 'new' ? 'New capabilities' : 'Deprecated'}
                  </button>
                ))}
              </div>
            </div>

            {/* Branch (only when more than one is available) */}
            {availableBranches.length > 1 && (
              <div>
                <label htmlFor="report-branch" className="text-sm font-medium text-slate-700 block mb-2">
                  Repository branch
                </label>
                <select
                  id="report-branch"
                  value={branch}
                  onChange={e => {
                    setVersion(null)
                    setBranch(e.target.value)
                  }}
                  className="px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-indigo-500 focus:border-transparent text-sm"
                >
                  {availableBranches.map(b => (
                    <option key={b} value={b}>{b}</option>
                  ))}
                </select>
              </div>
            )}

            {/* OS */}
            <div>
              <span className="text-sm font-medium text-slate-700 block mb-2">Operating system</span>
              {availableOS.length === 0 ? (
                <span className="text-sm text-slate-500">No version data available for this branch.</span>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {availableOS.map(osName => {
                    const Icon = OS_ICONS[osName as keyof typeof OS_ICONS]
                    return (
                      <button
                        key={osName}
                        onClick={() => {
                          setVersion(null)
                          setOs(osName)
                        }}
                        className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors border ${
                          os === osName
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white text-slate-600 border-slate-300 hover:border-slate-400'
                        }`}
                      >
                        {Icon && <Icon className="w-4 h-4" />}
                        <span>{osName}</span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Version */}
            {availableVersions.length > 0 && (
              <div>
                <label htmlFor="report-version" className="text-sm font-medium text-slate-700 block mb-2">
                  {os} version
                </label>
                <select
                  id="report-version"
                  value={version || ''}
                  onChange={e => setVersion(e.target.value)}
                  className="px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-indigo-500 focus:border-transparent text-sm"
                >
                  {availableVersions.map(v => (
                    <option key={v} value={v}>{v}</option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>

        {/* Loading / error states */}
        {loading && (
          <div className="text-center py-16 no-print">
            <Loader2 className="animate-spin h-10 w-10 text-indigo-600 mx-auto mb-3" />
            <p className="text-slate-500 text-sm">Loading policies for {branch}…</p>
          </div>
        )}

        {error && !loading && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-6 text-center no-print">
            <AlertTriangle className="h-8 w-8 text-red-500 mx-auto mb-2" />
            <p className="text-red-700 mb-3">{error}</p>
            <button
              onClick={() => fetchPolicies()}
              className="px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 transition-colors text-sm font-medium"
            >
              Retry
            </button>
          </div>
        )}

        {/* Report */}
        {!loading && !error && os && version && (
          <div className="report-print">
            {/* Report header / summary */}
            <div className="bg-white rounded-lg border border-slate-300 shadow-sm p-6 mb-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <Sparkles className={`w-5 h-5 ${accent.icon}`} />
                    <h2 className="text-2xl font-bold text-slate-900">{reportTitle}</h2>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700 font-mono">
                      {branch}
                    </span>
                    <span>Generated {generatedOn}</span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 no-print">
                  <button
                    onClick={handleExportMarkdown}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-white text-slate-700 border border-slate-300 rounded-md hover:border-slate-400 hover:text-slate-900 transition-colors text-sm font-medium"
                  >
                    <Download className="w-4 h-4" />
                    Markdown
                  </button>
                  <button
                    onClick={handleExportCsv}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-white text-slate-700 border border-slate-300 rounded-md hover:border-slate-400 hover:text-slate-900 transition-colors text-sm font-medium"
                  >
                    <Download className="w-4 h-4" />
                    CSV
                  </button>
                  <button
                    onClick={handlePrint}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 transition-colors text-sm font-medium"
                  >
                    <Printer className="w-4 h-4" />
                    Print / PDF
                  </button>
                </div>
              </div>
            </div>

            {/* Empty state */}
            {!hasResults && (
              <div className="bg-white rounded-lg border border-slate-300 shadow-sm p-10 text-center">
                <p className="text-slate-600">
                  {labels.emptyState} in <span className="font-semibold">{os} {version}</span>.
                </p>
              </div>
            )}

            {/* Entirely new/deprecated payloads */}
            {newPayloadRows.length > 0 && (
              <section className="bg-white rounded-lg border border-slate-300 shadow-sm overflow-hidden mb-6">
                <div className="px-6 py-4 border-b border-slate-200">
                  <h3 className="text-lg font-semibold text-slate-900">
                    {labels.payloadsHeading}{' '}
                    <span className="text-slate-400 font-normal">({newPayloadRows.length})</span>
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="text-left font-medium px-6 py-3">Payload</th>
                        <th className="text-left font-medium px-6 py-3">Category</th>
                        <th className="text-left font-medium px-6 py-3">Platforms</th>
                        <th className="text-right font-medium px-6 py-3">Links</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {newPayloadRows.map(r => (
                        <tr key={r.payloadType} className="hover:bg-slate-50">
                          <td className="px-6 py-3 align-top">
                            <Link
                              href={`/detail?type=${encodeURIComponent(r.payloadType)}&branch=${encodeURIComponent(branch)}`}
                              className="font-medium text-slate-900 hover:text-slate-600"
                            >
                              {r.title}
                            </Link>
                            <div className="text-xs text-slate-400 font-mono break-all">{r.payloadType}</div>
                          </td>
                          <td className="px-6 py-3 align-top text-slate-600 whitespace-nowrap">{r.category}</td>
                          <td className="px-6 py-3 align-top">
                            <div className="flex flex-wrap gap-1">
                              {r.supportedOS.map(o => (
                                <span
                                  key={o}
                                  className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border ${
                                    OS_COLORS[o as keyof typeof OS_COLORS] || 'bg-slate-100 text-slate-700 border-slate-200'
                                  }`}
                                >
                                  {o}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="px-6 py-3 align-top">
                            <div className="flex items-center justify-end gap-3 whitespace-nowrap">
                              {r.fileUrl && (
                                <a
                                  href={r.fileUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" /> YAML
                                </a>
                              )}
                              {showAppleDocs && (
                                <a
                                  href={r.appleDocsUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" /> Docs
                                </a>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* Payloads with new/deprecated keys */}
            {changedKeyRows.length > 0 && (
              <section className="bg-white rounded-lg border border-slate-300 shadow-sm overflow-hidden mb-6">
                <div className="px-6 py-4 border-b border-slate-200">
                  <h3 className="text-lg font-semibold text-slate-900">
                    {labels.keysHeading}{' '}
                    <span className="text-slate-400 font-normal">({changedKeyRows.length})</span>
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="text-left font-medium px-6 py-3 w-1/4">Payload</th>
                        <th className="text-left font-medium px-6 py-3">{labels.keysColumn}</th>
                        <th className="text-right font-medium px-6 py-3">Links</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {changedKeyRows.map(r => (
                        <tr key={r.payloadType} className="hover:bg-slate-50">
                          <td className="px-6 py-3 align-top">
                            <Link
                              href={`/detail?type=${encodeURIComponent(r.payloadType)}&branch=${encodeURIComponent(branch)}&status=${reportType}`}
                              className="font-medium text-slate-900 hover:text-slate-600"
                            >
                              {r.title}
                            </Link>
                            <div className="text-xs text-slate-400 font-mono break-all">{r.payloadType}</div>
                          </td>
                          <td className="px-6 py-3 align-top">
                            <div className="flex flex-wrap gap-1.5">
                              {r.changedKeys.map(k => (
                                <code
                                  key={k.key}
                                  title={k.title}
                                  className="text-xs bg-slate-100 border border-slate-200 rounded px-1.5 py-0.5 text-slate-800 break-all"
                                >
                                  {k.key}
                                </code>
                              ))}
                            </div>
                          </td>
                          <td className="px-6 py-3 align-top">
                            <div className="flex items-center justify-end gap-3 whitespace-nowrap">
                              {r.fileUrl && (
                                <a
                                  href={r.fileUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" /> YAML
                                </a>
                              )}
                              {showAppleDocs && (
                                <a
                                  href={r.appleDocsUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" /> Docs
                                </a>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
