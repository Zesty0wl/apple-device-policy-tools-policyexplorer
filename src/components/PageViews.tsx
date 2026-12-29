'use client'

import { useEffect, useRef } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { track } from '@/lib/analytics'

/** Records each page once, and each policy as a page of its own. Filters and other choices on a page aren't new pages. */
export default function PageViews() {
  const pathname = usePathname()
  const type = useSearchParams().get('type') ?? ''
  const page = pathname.endsWith('/detail') ? `${pathname}?${type}` : pathname
  const last = useRef('')
  useEffect(() => {
    const record = () => {
      if (last.current === page) return
      last.current = page
      track('pageview')
    }
    // A page the browser loads ahead of time doesn't count until it's looked at.
    if (!(document as Document & { prerendering?: boolean }).prerendering) return record()
    document.addEventListener('prerenderingchange', record, { once: true })
    return () => document.removeEventListener('prerenderingchange', record)
  }, [page])
  return null
}
