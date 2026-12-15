'use client'

import { useState } from 'react'
import { Copy, Check } from 'lucide-react'
import { track } from '@/lib/analytics'

interface CopyBlockProps {
  text: string
  // Optional caption shown above the block (e.g. "Prompt", "URL").
  label?: string
  // Render compactly on one line (for short values like a URL).
  inline?: boolean
}

// A monospace block with a one-click copy button — the core UX of the
// "for agents" onboarding page, so a human can hand the snippet to their model.
export default function CopyBlock({ text, label, inline = false }: CopyBlockProps) {
  const [copied, setCopied] = useState(false)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      track('Copy Snippet', { label: label || 'unlabelled', page: 'for-agents' })
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard may be unavailable (e.g. insecure context); fail quietly.
    }
  }

  return (
    <div className="relative">
      {label && (
        <div className="text-xs font-medium uppercase tracking-wide text-slate-500 mb-1.5">
          {label}
        </div>
      )}
      <pre
        className={`overflow-x-auto rounded-lg bg-slate-900 text-slate-100 text-sm p-4 pr-12 ${
          inline ? 'whitespace-pre' : 'whitespace-pre-wrap break-words'
        }`}
      >
        <code>{text}</code>
      </pre>
      <button
        type="button"
        onClick={copy}
        aria-label="Copy to clipboard"
        className="absolute top-2 right-2 inline-flex items-center gap-1 rounded-md bg-slate-700/80 hover:bg-slate-600 text-slate-100 text-xs px-2 py-1.5 transition-colors"
      >
        {copied ? (
          <>
            <Check className="w-3.5 h-3.5" /> Copied
          </>
        ) : (
          <>
            <Copy className="w-3.5 h-3.5" /> Copy
          </>
        )}
      </button>
    </div>
  )
}
