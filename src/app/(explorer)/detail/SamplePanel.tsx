'use client'

import { useEffect, useMemo, useState } from 'react'
import { Download } from 'lucide-react'
import CopyButton from '@/components/CopyButton'
import { track } from '@/lib/analytics'
import { UUID_MARK } from '@/lib/starter'

export interface Sample {
  name: string
  note?: string
  /** What's wrong with it, if anything. */
  problem?: string
  text: string
  fileName: string
}

export default function SamplePanel({ samples, policy }: { samples: Sample[]; policy: string }) {
  const [index, setIndex] = useState(0)
  const [ids, setIds] = useState<string[]>([])
  // Only in the browser: the page itself is cached and shared by everyone.
  useEffect(() => setIds([crypto.randomUUID(), crypto.randomUUID()].map(u => u.toUpperCase())), [])
  const sample = samples[index]!
  const text = useMemo(() => sample.text.replace(UUID_MARK, mark => ids[Number(mark.slice(-1)) - 1] ?? mark), [sample, ids])

  const download = () => {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/octet-stream' }))
    const link = document.createElement('a')
    link.href = url
    link.download = sample.fileName
    link.click()
    URL.revokeObjectURL(url)
    track('Sample Download', { policy, sample: sample.name })
  }

  return (
    <div className="border-t border-slate-200 p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {samples.length > 1 && (
          <select
            aria-label="Sample"
            value={index}
            onChange={e => setIndex(Number(e.target.value))}
            className="min-h-9 max-w-full rounded-md border border-slate-300 bg-white py-1.5 pl-3 pr-8 text-sm"
          >
            {samples.map((s, i) => <option key={i} value={i}>{s.name}</option>)}
          </select>
        )}
        <CopyButton text={text} label="Copy this sample" event={{ policy, what: 'sample' }}>Copy</CopyButton>
        <button type="button" onClick={download} className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 transition-colors hover:border-slate-400 hover:text-slate-900">
          <Download className="h-4 w-4" aria-hidden="true" />
          Download
        </button>
      </div>
      {sample.problem && <p className="mb-3 max-w-prose rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">{sample.problem}</p>}
      {sample.note && <p className="mb-3 max-w-prose text-sm text-slate-600">{sample.note}</p>}
      <pre tabIndex={0} aria-label={sample.name} className="max-h-[28rem] overflow-auto rounded-md bg-slate-900 p-4 font-mono text-xs leading-5 text-slate-100 [tab-size:2]">{text}</pre>
    </div>
  )
}
