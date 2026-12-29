type QwaProps = Record<string, string | number | boolean>
type Qwa = ((event: string, options?: { props?: QwaProps; url?: string }) => void) & { q?: unknown[][] }

declare global {
  interface Window {
    qwa?: Qwa
  }
}

/**
 * The address a page is recorded under. Every policy shares /detail and differs only in its query, which analytics
 * leaves out of page names, so each one is recorded as /detail/<policy> instead (next.config.ts makes that address
 * work). The query stays, for campaign tags.
 */
export function recordedAddress(href: string): string {
  const url = new URL(href)
  const type = url.searchParams.get('type')
  if (type && /\/detail\/?$/.test(url.pathname)) url.pathname = `${url.pathname.replace(/\/$/, '')}/${encodeURIComponent(type)}`
  return url.href
}

/**
 * Sends a custom event to Quick Web Analytics. Calls made before the deferred
 * tracker script loads are queued and replayed once it does. Does nothing when
 * analytics isn't configured.
 */
export function track(event: string, props?: QwaProps): void {
  if (typeof window === 'undefined') return
  if (!window.qwa) {
    if (!document.querySelector('script[data-analytics]')) return
    const stub: Qwa = (...args) => { (stub.q = stub.q || []).push(args) }
    window.qwa = stub
  }
  window.qwa(event, { url: recordedAddress(window.location.href), ...(props && { props }) })
}
