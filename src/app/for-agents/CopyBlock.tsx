import CopyButton from '@/components/CopyButton'

/** Text to copy, with its label and button above it so that neither covers the other. */
export default function CopyBlock({ text, label }: { text: string; label: string }) {
  return (
    <div className="overflow-hidden rounded-md border border-slate-300">
      <div className="flex items-center justify-between gap-3 border-b border-slate-300 bg-slate-50 py-1.5 pl-4 pr-1.5 text-sm font-medium text-slate-700">
        {label}
        <CopyButton text={text} label={`Copy: ${label}`} event={{ label, page: 'for-agents' }}>Copy</CopyButton>
      </div>
      <pre tabIndex={0} aria-label={label} className="overflow-x-auto whitespace-pre-wrap bg-slate-900 p-4 text-[13px] leading-6 text-slate-100 [overflow-wrap:anywhere]"><code>{text}</code></pre>
    </div>
  )
}
