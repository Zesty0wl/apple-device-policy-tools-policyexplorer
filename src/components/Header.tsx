'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { BASE_PATH } from '@/lib/site'

const NAV = [
  { name: 'Policies', href: '/', also: '/detail' },
  { name: 'What’s new', href: '/report' },
  { name: 'Graph', href: '/graph' },
  { name: 'For AI', href: '/for-agents' },
]

export default function Header() {
  const pathname = usePathname()
  return (
    <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white">
      <a href="#content" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-40 focus:rounded-md focus:bg-indigo-600 focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white">Skip to content</a>
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4">
        <Link href="/" aria-label="Apple Device Policy, home" className="flex shrink-0 items-center gap-2 rounded">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`${BASE_PATH}/logo-96.png`} alt="" width={28} height={28} className="h-7 w-7" />
          <span className="hidden font-semibold tracking-tight text-slate-900 sm:inline">Apple Device Policy</span>
        </Link>
        <nav aria-label="Main" className="flex items-center gap-0.5 sm:gap-1">
          {NAV.map(item => {
            const active = pathname === item.href || pathname === item.also
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={pathname === item.href ? 'page' : undefined}
                className={`whitespace-nowrap rounded-md px-2.5 py-2 text-sm font-medium transition-colors sm:px-3 ${active ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}`}
              >
                {item.name}
              </Link>
            )
          })}
        </nav>
      </div>
    </header>
  )
}
