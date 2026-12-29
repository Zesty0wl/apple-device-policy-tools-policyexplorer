import { cache } from 'react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowDown, ArrowLeft, ChevronRight, ExternalLink } from 'lucide-react'
import CopyButton from '@/components/CopyButton'
import RichText from '@/components/RichText'
import { appleDocsUrl } from '@/lib/appleDocs'
import { availability, type Availability } from '@/lib/availability'
import { hasBranch, openBranch } from '@/lib/policyData'
import { settingRows } from '@/lib/policyRows'
import type { PolicyDefinition, PolicySummary } from '@/lib/policyTypes'
import { pageMetadata } from '@/lib/pageMetadata'
import { relatedPolicies } from '@/lib/related'
import { sampleProblem } from '@/lib/sampleCheck'
import { plainText } from '@/lib/richText'
import { buildStarter } from '@/lib/starter'
import { equivalents } from '@/lib/equivalents'
import { displayTitle, firstValues, OS_ICONS } from '@/lib/utils'
import RelatedPolicies from './RelatedPolicies'
import SamplePanel, { type Sample } from './SamplePanel'
import SettingsList from './SettingsList'

export const dynamic = 'force-dynamic'

type Search = Partial<Record<'type' | 'branch' | 'search' | 'os' | 'category' | 'status', string | string[]>>
interface Props { searchParams: Promise<Search> }

interface Found { policy: PolicyDefinition; summary: PolicySummary | undefined; id: string; identifier: string }

// A branch that doesn't exist has no policies; it must not quietly show another branch's.
const findPolicy = cache(async (type: string | undefined, branch: string): Promise<Found | null> => {
  if (!type || !(await hasBranch(branch))) return null
  const data = await openBranch(branch)
  const policies = await data.policies()
  // Addresses are often typed or pasted with the wrong capitals.
  const lower = type.toLowerCase()
  const policy = await data.detail(type) ?? await data.detail(policies.find(p => p.payloadType.toLowerCase() === lower || p.identifier?.toLowerCase() === lower)?.payloadType ?? '')
  if (!policy) return null
  const identifier = policy.payload.payloadtype || policy.payload.declarationtype || type
  const summary = policies.find(p => p.payloadType.toLowerCase() === lower) ?? policies.find(p => p.identifier === identifier && p.title === policy.title)
  return { policy, summary, identifier, id: summary?.payloadType ?? type }
})

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { type, branch = 'release' } = firstValues(await searchParams)
  const found = await findPolicy(type, branch)
  if (!found) return { title: { absolute: 'Policy not found | Apple Device Policy Explorer' }, robots: 'noindex' }

  const { policy, summary, identifier, id } = found
  const kind = policy.payload.declarationtype ? 'DDM declaration' : 'MDM payload'
  const title = `${displayTitle(policy.title)} (${identifier}) – Apple ${kind}`
  const platforms = summary?.supportedOS.join(', ')
  const description = `${plainText(policy.description)} Settings, allowed values and requirements${platforms ? ` for ${platforms}` : ''}, with a sample.`
  return pageMetadata({
    title,
    description,
    type: 'article',
    // Keep the branch: every address in the sitemap has one.
    path: `/detail?type=${encodeURIComponent(id)}&branch=${encodeURIComponent(branch)}`,
  })
}

const APPLY: Record<string, string> = {
  single: 'Only one declaration of this type takes effect on a device.',
  multiple: 'Each declaration of this type is applied separately.',
  combined: 'If a device has several of these, their settings are combined.',
}
const list = (items: string[]) => items.map((s, i) => (i ? s : s[0]!.toUpperCase() + s.slice(1))).join(', ')
const ENROLMENTS: Record<string, string> = { supervised: 'supervised', device: 'device', user: 'user', local: 'local' }

/** The columns that say something for this policy, and what each platform needs. */
function requirementColumns(platforms: Availability[]): Array<{ heading: string; cell: (a: Availability) => React.ReactNode }> {
  const some = (test: (a: Availability) => unknown) => platforms.some(test)
  const mode = (m?: string) => (m === 'allowed' || !m ? 'Yes' : m === 'forbidden' ? 'No' : m === 'ignored' ? 'Ignored' : 'Required')
  const columns: Array<{ heading: string; cell: (a: Availability) => React.ReactNode } | false> = [
    { heading: 'From', cell: a => a.introduced },
    some(a => a.deprecated) && { heading: 'Deprecated', cell: a => (a.deprecated ? <span className="font-medium text-red-700">{a.deprecated}</span> : '–') },
    some(a => a.removed) && { heading: 'Removed', cell: a => (a.removed ? <span className="font-medium text-red-700">{a.removed}</span> : '–') },
    some(a => a.enrollments)
      ? { heading: 'Enrolment types', cell: a => (a.enrollments ? list(a.enrollments.map(e => ENROLMENTS[e] ?? e)) : '–') }
      : { heading: 'Supervised', cell: a => (a.supervised ? 'Required' : 'Not needed') },
    some(a => a.scopes) && { heading: 'Scope', cell: a => (a.scopes?.length ? list(a.scopes) : '–') },
    some(a => a.channels) && { heading: 'Channel', cell: a => (a.channels ? list(a.channels) : '–') },
    some(a => a.manualInstall !== undefined) && { heading: 'Install by hand', cell: a => (a.manualInstall === undefined ? '–' : a.manualInstall ? 'Yes' : 'No, MDM only') },
    some(a => a.userApproved) && { heading: 'User-approved MDM', cell: a => (a.userApproved ? 'Required' : 'Not needed') },
    some(a => a.userEnrollment) && { heading: 'User Enrolment', cell: a => (a.userEnrollment ? mode(a.userEnrollment) : '–') },
    some(a => a.sharedIPad) && { heading: 'Shared iPad', cell: a => (a.sharedIPad ? mode(a.sharedIPad) : '–') },
  ]
  return columns.filter(c => c !== false)
}

function samples(policy: PolicyDefinition, id: string, identifier: string): Sample[] {
  const files = (policy.examples ?? []).flatMap(e => (e.files ?? []).filter(f => f.text).map(f => ({ ...f, title: e.title })))
  const result: Sample[] = files.map((f, i) => ({
    name: files.length > 1 ? `Apple’s example ${i + 1}` : 'Apple’s example',
    note: f.description,
    problem: sampleProblem(f.text!, identifier),
    text: f.text!,
    fileName: `${id}-example${files.length > 1 ? i + 1 : ''}.${f.file.endsWith('.plist') ? 'mobileconfig' : f.file.split('.').pop()}`,
  }))
  const starter = buildStarter(policy)
  if (starter) {
    result.push({
      name: starter.note ? 'Starter' : 'Starter with required settings only',
      note: starter.note ? `${starter.note} Change the placeholder values, and the identifiers that start with com.example, before you use it.` : `${starter.required ? 'Has every setting Apple marks as required. Change the placeholder values' : 'Apple marks nothing here as required, so add the settings you want'}${starter.format === 'mobileconfig' ? ', and the identifiers that start with com.example,' : ''} before you use it.`,
      text: starter.text,
      fileName: `${id}-starter.${starter.format}`,
    })
  }
  // Start with one that works.
  return result.sort((a, b) => Number(!!a.problem) - Number(!!b.problem))
}

const button = 'inline-flex min-h-9 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 transition-colors hover:border-slate-400 hover:text-slate-900'

export default async function PolicyDetail({ searchParams }: Props) {
  const { type, branch = 'release', search = '', os = '', category, status } = firstValues(await searchParams)
  const found = await findPolicy(type, branch)
  if (!found) notFound()
  const { policy, summary, identifier, id } = found
  const data = await openBranch(branch)
  const related = relatedPolicies(id, await data.relationships(), await data.policies())

  const newer = policy.isDeprecated ? (await data.policies()).filter(p => equivalents(id).includes(p.payloadType)) : []

  const back = new URLSearchParams()
  if (branch !== 'release') back.set('branch', branch)
  for (const [key, value] of Object.entries({ search, os, category, status })) if (value && value !== 'all') back.set(key, value)
  const backHref = `/${back.size ? `?${back}` : ''}`

  const platforms = availability(policy.payload.supportedOS)
  const columns = requirementColumns(platforms)
  const rows = settingRows(policy)
  const sampleList = samples(policy, id, identifier)
  const notes = [policy.payload.content, ...(policy.notes ?? []).map(n => [n.title && `**${n.title}**`, n.content].filter(Boolean).join('\n\n'))].filter((n): n is string => !!n?.trim() && n.trim() !== policy.description?.trim())
  const statusItems = policy['related-status-items'] ?? []
  const removed = platforms.filter(p => p.removed)
  const deprecated = platforms.filter(p => p.deprecated && !p.removed)
  const single = platforms.filter(p => p.single)
  const isDDM = !!policy.payload.declarationtype
  // Name every platform that got it in the same yearly release, and not only those whose newest version is the one that added it.
  const newest = policy.isNew ? Math.max(...platforms.map(p => parseInt(p.introduced))) : 0
  const newIn = Object.entries(Object.groupBy(platforms.filter(p => newest && parseInt(p.introduced) === newest), p => p.introduced))
    .map(([version, list]) => `${list!.map(p => p.os).join(', ')} ${version}`).join('; ')

  return (
    <main className="min-h-screen bg-slate-100">
      <div className="mx-auto max-w-6xl space-y-5 px-4 py-6">
        <Link href={backHref} className="inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {back.size ? 'Back to results' : 'All policies'}
        </Link>

        <section className="rounded-lg border border-slate-300 bg-white p-4 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
            <span className="rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 text-slate-700">{isDDM ? (summary?.category.replace('Declarative ', 'DDM ').toLowerCase().replace('ddm', 'DDM') ?? 'DDM') : 'MDM profile'}</span>
            {branch !== 'release' && <span className="rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-amber-900">Pre-release: {branch}</span>}
            {newIn && <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-emerald-800">New in {newIn}</span>}
            {removed.length > 0 && <span className="rounded border border-red-700 bg-red-700 px-1.5 py-0.5 text-white">Removed in {removed.map(p => `${p.os} ${p.removed}`).join(', ')}</span>}
            {deprecated.length > 0 && <span className="rounded border border-red-200 bg-red-50 px-1.5 py-0.5 text-red-800">Deprecated in {deprecated.map(p => `${p.os} ${p.deprecated}`).join(', ')}</span>}
          </div>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 [overflow-wrap:anywhere] sm:text-3xl">{displayTitle(policy.title)}</h1>
          <div className="mt-1 flex items-center gap-1">
            <code className="min-w-0 font-mono text-sm text-slate-700 [overflow-wrap:anywhere]">{identifier}</code>
            <CopyButton text={identifier} label={`Copy ${identifier}`} event={{ policy: id, what: 'identifier' }} />
          </div>
          <RichText text={policy.description} className="mt-3 max-w-prose text-base text-slate-700" />
          {newer.length > 0 && (
            <p className="mt-3 text-sm text-slate-700">
              Newer equivalent: {newer.map((p, i) => <span key={p.payloadType}>{i > 0 && ', '}<Link href={`/detail?type=${encodeURIComponent(p.payloadType)}&branch=${encodeURIComponent(branch)}`} className="font-medium text-indigo-700 underline underline-offset-2 hover:text-indigo-900">{displayTitle(p.title)}</Link></span>)}
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            {rows.length > 0 && (
              <a href="#settings" className="inline-flex min-h-9 items-center gap-1.5 rounded-md bg-indigo-600 px-3 text-sm font-medium text-white transition-colors hover:bg-indigo-700">
                <ArrowDown className="h-4 w-4" aria-hidden="true" />{rows.length} {rows.length === 1 ? 'setting' : 'settings'}
              </a>
            )}
            {Object.values(related).some(r => r.length) && <a href="#related" className={button}>Related policies</a>}
            {branch === 'release' && (
              <a href={appleDocsUrl(policy.title)} target="_blank" rel="noopener noreferrer" className={button}>
                <ExternalLink className="h-4 w-4" aria-hidden="true" />Apple’s documentation
              </a>
            )}
            {summary?.fileUrl && (
              <a href={summary.fileUrl} target="_blank" rel="noopener noreferrer" className={button}>
                <ExternalLink className="h-4 w-4" aria-hidden="true" />Source on GitHub
              </a>
            )}
          </div>
        </section>

        {platforms.length > 0 && (
          <section aria-labelledby="needs-heading" className="rounded-lg border border-slate-300 bg-white shadow-sm">
            <h2 id="needs-heading" className="px-4 pt-4 text-lg font-semibold text-slate-900 sm:px-5">Where it works</h2>
            {/* A table from tablet size up, and one block per platform on phones. */}
            <table className="mb-1 mt-1 hidden w-full text-left text-sm md:table">
              <thead>
                <tr className="text-slate-600">
                  <th scope="col" className="px-5 py-2 font-medium">Platform</th>
                  {columns.map(c => <th key={c.heading} scope="col" className="py-2 pr-5 font-medium">{c.heading}</th>)}
                </tr>
              </thead>
              <tbody>
                {platforms.map(p => {
                  const Icon = OS_ICONS[p.os]
                  return (
                    <tr key={p.os} className="border-t border-slate-200">
                      <th scope="row" className="px-5 py-1.5 font-medium text-slate-900"><span className="inline-flex items-center gap-2"><Icon className="h-4 w-4 text-slate-500" aria-hidden="true" />{p.os}</span></th>
                      {columns.map(c => <td key={c.heading} className="py-1.5 pr-5 text-slate-700">{c.cell(p)}</td>)}
                    </tr>
                  )
                })}
              </tbody>
            </table>
            <ul className="mt-2 divide-y divide-slate-200 md:hidden">
              {platforms.map(p => {
                const Icon = OS_ICONS[p.os]
                return (
                  <li key={p.os} className="px-4 py-3">
                    <h3 className="flex items-center gap-2 text-sm font-medium text-slate-900"><Icon className="h-4 w-4 text-slate-500" aria-hidden="true" />{p.os}</h3>
                    <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5 text-sm">
                      {columns.map(c => <div key={c.heading} className="contents"><dt className="text-slate-600">{c.heading}</dt><dd className="text-slate-800">{c.cell(p)}</dd></div>)}
                    </dl>
                  </li>
                )
              })}
            </ul>
            {single.length > 0 && <p className="border-t border-slate-200 px-4 py-3 text-sm text-slate-600 sm:px-5">A device can have only one of these{single.length < platforms.length && ` on ${single.map(p => p.os).join(', ')}`}.</p>}
            {policy.payload.apply && <p className="border-t border-slate-200 px-4 py-3 text-sm text-slate-600 sm:px-5">{APPLY[policy.payload.apply] ?? policy.payload.apply}</p>}
          </section>
        )}

        {(notes.length > 0 || statusItems.length > 0) && (
          <section aria-labelledby="notes-heading" className="rounded-lg border border-slate-300 bg-white p-4 shadow-sm sm:p-5">
            <h2 id="notes-heading" className="text-lg font-semibold text-slate-900">Notes from Apple</h2>
            {notes.map((n, i) => <RichText key={i} text={n} className="mt-2 max-w-prose text-sm leading-6 text-slate-700" />)}
            {statusItems.length > 0 && (
              <div className="mt-3 text-sm text-slate-700">
                <h3 className="font-medium text-slate-900">Status items it reports</h3>
                <ul className="mt-1 space-y-1">
                  {statusItems.map((s, i) => (
                    <li key={i}>
                      {(s['status-items'] ?? []).map(name => <code key={name} className="mr-1 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs [overflow-wrap:anywhere]">{name}</code>)}
                      {s.note && <span className="text-slate-600"> {plainText(s.note)}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}

        {sampleList.length > 0 && (
          <details className="group rounded-lg border border-slate-300 bg-white shadow-sm">
            <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg p-4 hover:bg-slate-50 sm:px-5 [&::-webkit-details-marker]:hidden">
              <ChevronRight className="h-4 w-4 text-slate-500 transition-transform group-open:rotate-90" aria-hidden="true" />
              <h2 className="text-lg font-semibold text-slate-900">Sample {isDDM ? 'declaration' : 'profile'}</h2>
              <span className="hidden text-sm text-slate-600 sm:inline">{sampleList.map(s => s.name).slice(0, 2).join(', ').replace('Starter with required settings only', 'starter')}</span>
            </summary>
            <SamplePanel samples={sampleList} policy={id} />
          </details>
        )}

        <SettingsList key={`${branch}:${id}`} rows={rows} policy={id} initialSearch={search} initialShow={status ?? ''} initialOS={os} />
        <RelatedPolicies related={related} branch={branch} />
      </div>
    </main>
  )
}
