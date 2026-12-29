import Link from 'next/link'
import { connection } from 'next/server'
import { openBranch } from '@/lib/policyData'

const link = 'inline-flex min-h-6 items-center hover:text-slate-900 hover:underline underline-offset-2'

export default async function Footer() {
  await connection() // or the 404 page would keep the date it was built with
  // A page mustn't fail because its footer can't say when the data was checked.
  const status = await openBranch().then(b => b.status()).catch(() => null)
  const checked = status?.isReady
    ? new Date(status.lastChecked).toLocaleString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })
    : null

  return (
    <footer className="no-print border-t border-slate-200 bg-white">
      <div className="mx-auto max-w-6xl px-4 py-8 text-sm text-slate-600">
        <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2">
          <Link href="/" className={link}>Policies</Link>
          <Link href="/report" className={link}>What’s new</Link>
          <Link href="/for-agents" className={link}>For AI</Link>
          <a href="https://github.com/apple/device-management" target="_blank" rel="noopener noreferrer" className={link}>Apple’s source data</a>
        </nav>
        <p className="mt-4 max-w-prose leading-6">
          An independent tool, not affiliated with or supported by Apple Inc. Check settings against Apple’s documentation and test them before you deploy.
          {checked && ` Last checked for changes on ${checked} UTC.`}
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
          <span>© {new Date().getFullYear()} Apple Device Policy Explorer</span>
          <a className="bzwrd-credit bzwrd-credit--light" href="https://bzwrd.co.uk" target="_blank" rel="noopener noreferrer" aria-label="Designed by bzwrd">
            Designed by{' '}
            <span className="bzwrd-credit__wm">bzwrd<span className="bzwrd-credit__caret" aria-hidden="true" /></span>
          </a>
        </div>
      </div>
    </footer>
  )
}
