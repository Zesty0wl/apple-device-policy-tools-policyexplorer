'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Download, Loader2, Printer } from 'lucide-react'
import { track } from '@/lib/analytics'
import { PLATFORMS } from '@/lib/availability'
import { CHANGE_LABELS, CHANGES, reportCsv, reportMarkdown, versionChoices, type Change, type Report } from '@/lib/report'
import { BASE_PATH } from '@/lib/site'

interface Props { report: Report; show: Change | 'all'; branch: string; availableBranches: string[] }

const select = 'min-h-10 w-full rounded-md border border-slate-300 bg-white py-1.5 pl-2.5 pr-6 text-sm text-slate-900'
const button = 'inline-flex min-h-9 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 transition-colors hover:border-slate-400 hover:text-slate-900'

export default function ReportControls({ report, show, branch, availableBranches }: Props) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const shown = show === 'all' ? CHANGES : [show]

  const go = (change: { os?: string; version?: string; show?: string; branch?: string }) => {
    const next = { os: report.os as string, version: report.version, show: show as string, branch, ...change }
    // Versions mean something different on each platform, so start from the newest again.
    if (change.os || change.branch) next.version = ''
    const params = new URLSearchParams({ os: next.os })
    if (next.version) params.set('version', next.version)
    if (next.show !== 'all') params.set('type', next.show)
    if (next.branch !== 'release') params.set('branch', next.branch)
    start(() => router.push(`/report?${params}`, { scroll: false }))
  }

  const link = (type: string, key?: string) =>
    `${location.origin}${BASE_PATH}/detail?type=${encodeURIComponent(type)}&branch=${encodeURIComponent(branch)}${key ? `#${encodeURIComponent(key)}` : ''}`
  const save = (format: 'md' | 'csv') => {
    const text = format === 'md'
      ? reportMarkdown(report, shown, branch, new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }), link)
      : reportCsv(report, shown, link)
    const url = URL.createObjectURL(new Blob([text], { type: format === 'md' ? 'text/markdown;charset=utf-8' : 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `changes-${report.os.toLowerCase()}-${report.version}${show === 'all' ? '' : `-${show}`}${branch === 'release' ? '' : `-${branch}`}.${format}`
    a.click()
    URL.revokeObjectURL(url)
    track('Report Export', { format: format === 'md' ? 'markdown' : 'csv', report: show, os: report.os, version: report.version, branch })
  }

  return (
    <div className="no-print mt-4 rounded-lg border border-slate-300 bg-white p-3 shadow-sm sm:p-4" aria-busy={pending}>
      <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-end">
        <label className="text-sm text-slate-600 sm:w-36">
          Platform
          <select className={`mt-1 ${select}`} value={report.os} onChange={e => go({ os: e.target.value })}>
            {PLATFORMS.map(os => <option key={os}>{os}</option>)}
          </select>
        </label>
        <label className="text-sm text-slate-600 sm:w-44">
          Version
          <select className={`mt-1 ${select}`} value={report.version} onChange={e => go({ version: e.target.value })}>
            {versionChoices(report.versions).map(({ major, updates }) => (
              <optgroup key={major} label={`${report.os} ${major}`}>
                <option value={major}>{major}, all updates</option>
                {updates.map(v => <option key={v}>{v}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        <label className="text-sm text-slate-600 sm:w-40">
          Show
          <select className={`mt-1 ${select}`} value={show} onChange={e => go({ show: e.target.value })}>
            <option value="all">All changes</option>
            {CHANGES.map(c => <option key={c} value={c}>{CHANGE_LABELS[c]}</option>)}
          </select>
        </label>
        {availableBranches.length > 1 && (
          <label className="text-sm text-slate-600 sm:w-48">
            Data
            <select className={`mt-1 ${select}`} value={branch} onChange={e => go({ branch: e.target.value })}>
              {availableBranches.map(b => <option key={b} value={b}>{b === 'release' ? 'Released' : `Pre-release: ${b.replace(/^seed_/, '')}`}</option>)}
            </select>
          </label>
        )}
        <div className="col-span-2 flex flex-wrap items-center gap-2 sm:ml-auto">
          {pending && <Loader2 className="h-4 w-4 animate-spin text-slate-500" aria-label="Loading" />}
          <button type="button" className={button} onClick={() => save('md')}><Download className="h-4 w-4" aria-hidden="true" />Markdown</button>
          <button type="button" className={button} onClick={() => save('csv')}><Download className="h-4 w-4" aria-hidden="true" />CSV</button>
          <button type="button" className={button} onClick={() => { track('Report Export', { format: 'print', report: show, os: report.os, version: report.version, branch }); window.print() }}><Printer className="h-4 w-4" aria-hidden="true" />Print</button>
        </div>
      </div>
    </div>
  )
}
