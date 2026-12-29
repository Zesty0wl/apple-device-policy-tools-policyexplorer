import { Fragment } from 'react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { openBranch } from '@/lib/policyData'
import { buildReport, CHANGE_LABELS, CHANGES, changeSummary, isMajor, versionLabel, type Change, type ReportPolicy } from '@/lib/report'
import { pageMetadata } from '@/lib/pageMetadata'
import { firstValues } from '@/lib/utils'
import ReportControls from './ReportControls'

export const dynamic = 'force-dynamic'

interface Props { searchParams: Promise<Partial<Record<'branch' | 'os' | 'version' | 'type', string | string[]>>> }

async function load({ searchParams }: Props) {
  const { branch, os, version, type } = firstValues(await searchParams)
  const data = await openBranch(branch)
  return { data, report: buildReport(await data.policies(), os, version), show: CHANGES.find(c => c === type) ?? ('all' as const) }
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { data, report } = await load(props)
  const name = `${report.os} ${report.version}`
  const title = `What’s new in ${name} for device management | Apple Device Policy Explorer`
  const description = `Every MDM and DDM policy and setting that Apple added, deprecated or removed in ${name}, from Apple’s own definitions.`
  const params = new URLSearchParams({ os: report.os, version: report.version })
  if (data.branch !== 'release') params.set('branch', data.branch)
  return pageMetadata({ title, description, path: `/report?${params}` })
}

/** Lets a long identifier wrap after a dot, not in the middle of a word. */
const breakable = (identifier: string) => identifier.split(/(?<=\.)/).map((part, i) => <Fragment key={i}>{i > 0 && <wbr />}{part}</Fragment>)

const INTRO: Record<Change, string> = {
  new: 'Added in this version.',
  deprecated: 'Still works, but Apple plans to remove it. Where there’s a newer equivalent, it’s named.',
  removed: 'No longer has any effect on this version or later.',
}

export default async function ReportPage(props: Props) {
  const { data, report, show } = await load(props)
  const shown = CHANGES.filter(c => (show === 'all' || show === c) && report.changes[c].length)
  const href = (p: ReportPolicy, key?: string) => hrefTo(p.payloadType, key)
  const hrefTo = (id: string, key?: string) =>
    `/detail?type=${encodeURIComponent(id)}&branch=${encodeURIComponent(data.branch)}${key ? `#${encodeURIComponent(key)}` : ''}`

  return (
    <main className="min-h-screen bg-slate-100">
      <div className="mx-auto max-w-6xl px-4 py-6">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">What changed in {report.os} {report.version}</h1>
        <p className="mt-1 max-w-prose text-sm leading-6 text-slate-600">
          Policies and settings that Apple added, deprecated or removed{isMajor(report.version) ? ` in any update to version ${report.version}` : ''}.
          {data.branch !== 'release' && ` This is pre-release data (${data.branch}) and may change.`}
        </p>
        {report.unknownVersion && report.version && <p role="status" className="mt-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">Apple’s definitions have no changes in {report.os} {report.unknownVersion}, so this shows {report.version}.</p>}
        <ReportControls report={report} show={show} branch={data.branch} availableBranches={data.availableBranches} />

        {shown.length > 1 && (
          <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm">
            {shown.map(c => <li key={c}><a href={`#${c}`} className="inline-flex min-h-6 items-center text-slate-700 hover:text-slate-900"><span className="mr-1.5 font-medium underline decoration-slate-400 underline-offset-2">{CHANGE_LABELS[c]}</span>{changeSummary(report.changes[c])}</a></li>)}
          </ul>
        )}

        {shown.length === 0 && (
          <div className="mt-4 rounded-lg border border-slate-300 bg-white px-6 py-12 text-center text-sm text-slate-600 shadow-sm">
            {data.ready ? `Apple’s definitions list ${show === 'all' ? 'no changes' : `nothing ${CHANGE_LABELS[show].toLowerCase()}`} in ${versionLabel(report.os, report.version)}.` : 'The data hasn’t loaded yet. Please try again shortly.'}
          </div>
        )}

        {shown.map(change => (
          <section key={change} id={change} aria-labelledby={`${change}-heading`} className="mt-5 scroll-mt-20 rounded-lg border border-slate-300 bg-white shadow-sm print:border-0 print:shadow-none">
            <div className="border-b border-slate-200 px-4 py-3 sm:px-5">
              <h2 id={`${change}-heading`} className="text-lg font-semibold text-slate-900">
                {CHANGE_LABELS[change]} <span className="font-normal text-slate-600">{changeSummary(report.changes[change])}</span>
              </h2>
              <p className="text-sm text-slate-600">{INTRO[change]}</p>
            </div>
            <ul className="divide-y divide-slate-200">
              {report.changes[change].map(p => (
                <li key={p.payloadType} className="px-4 py-3 sm:px-5 lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:gap-6 print:break-inside-avoid">
                  <div>
                    <h3 className="text-sm font-medium"><Link href={href(p)} prefetch={false} className="inline-block py-0.5 text-slate-900 hover:text-indigo-700">{p.title}</Link></h3>
                    <p className="font-mono text-xs leading-5 text-slate-600">{breakable(p.identifier)}</p>
                  </div>
                  <div className="mt-1 min-w-0 lg:mt-0">
                  {p.version && (
                    <p className="text-sm leading-6 text-slate-600"><span className="font-medium text-slate-900">Whole policy, {report.os} {p.version}.</span> {p.summary}{p.newer.length > 0 && <> Newer equivalent: {p.newer.map((n, i) => <span key={n.id}>{i > 0 && ', '}<Link href={hrefTo(n.id)} prefetch={false} className="font-medium text-indigo-700 underline underline-offset-2 hover:text-indigo-900">{n.title}</Link></span>)}.</>}</p>
                  )}
                  {p.keys.length > 0 && (
                    <ul className="space-y-1.5">
                      {p.keys.map(k => (
                        <li key={k.key} className="text-sm leading-6 text-slate-600">
                          <Link href={href(p, k.key)} prefetch={false} className="inline-block py-1 font-mono text-xs font-medium text-slate-900 underline decoration-slate-300 underline-offset-2 [overflow-wrap:anywhere] hover:text-indigo-700">{k.key}</Link>
                          {isMajor(report.version) && <span className="ml-2 whitespace-nowrap text-xs">{report.os} {k.version}</span>}
                          {(k.summary || k.title) && <span className="block">{k.summary || k.title}</span>}
                        </li>
                      ))}
                    </ul>
                  )}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </main>
  )
}
