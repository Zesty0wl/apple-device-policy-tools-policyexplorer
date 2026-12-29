'use client'

import { useEffect } from 'react'
import { recordedAddress, track } from '@/lib/analytics'

// For a missing policy, Next sends an empty page and draws it in the browser. Scripts drawn that way never run, so the
// analytics script has to be started by hand. The id only shows which kind of page this is until it's been drawn.
let drawnHere = typeof document !== 'undefined' && document.documentElement.id === '__next_error__'

function startAnalytics() {
  drawnHere = false
  const drawn = document.querySelector('script[data-analytics]')
  if (!drawn) return
  const script = document.createElement('script')
  for (const { name, value } of drawn.attributes) if (name !== 'data-analytics') script.setAttribute(name, value)
  document.head.appendChild(script)
}

/** Records an address that led nowhere, to find broken links. */
export default function NotFoundEvent() {
  useEffect(() => {
    if (drawnHere) startAnalytics()
    track('404', { path: new URL(recordedAddress(window.location.href)).pathname.slice(0, 200) })
  }, [])
  return null
}
