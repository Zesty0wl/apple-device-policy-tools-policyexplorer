type QwaProps = Record<string, string | number | boolean>
type Qwa = ((event: string, options?: { props?: QwaProps }) => void) & { q?: unknown[][] }

declare global {
  interface Window {
    qwa?: Qwa
  }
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
  window.qwa(event, props ? { props } : undefined)
}
