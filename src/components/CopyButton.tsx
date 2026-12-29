'use client'

import { useEffect, useState } from 'react'
import { Check, Copy, Link2 } from 'lucide-react'
import { track } from '@/lib/analytics'

interface Props {
  text: string | (() => string)
  /** What's being copied, for screen readers: "Copy allowCamera". */
  label: string
  /** Visible text. Without it, only the icon shows. */
  children?: string
  icon?: 'copy' | 'link'
  event?: Record<string, string>
  className?: string
}

export default function CopyButton({ text, label, children, icon = 'copy', event, className = '' }: Props) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')
  useEffect(() => {
    if (state === 'idle') return
    const timer = setTimeout(() => setState('idle'), 1800)
    return () => clearTimeout(timer)
  }, [state])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(typeof text === 'function' ? text() : text)
      setState('copied')
      if (event) track('Copy', event)
    } catch {
      setState('failed')
    }
  }
  const Icon = state === 'copied' ? Check : icon === 'link' ? Link2 : Copy
  return (
    <button
      type="button"
      onClick={copy}
      aria-label={label}
      title={label}
      className={children
        ? `inline-flex min-h-9 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 transition-colors hover:border-slate-400 hover:text-slate-900 ${className}`
        : `inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 ${className}`}
    >
      <Icon className={`h-4 w-4 ${state === 'copied' ? 'text-emerald-600' : ''}`} aria-hidden="true" />
      {children && <span>{state === 'copied' ? 'Copied' : state === 'failed' ? 'Couldn’t copy' : children}</span>}
      <span role="status" className="sr-only">{state === 'copied' ? 'Copied' : state === 'failed' ? 'Couldn’t copy' : ''}</span>
    </button>
  )
}
