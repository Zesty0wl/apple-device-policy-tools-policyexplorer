'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { BASE_PATH } from '@/lib/site'
import { Search, Bot } from 'lucide-react'

export default function Header() {
  const pathname = usePathname()

  const nav = [
    { name: 'Policy Explorer', href: '/', icon: Search },
    { name: 'For AI', href: '/for-agents', icon: Bot },
  ]

  const linkClasses = (isActive: boolean) =>
    `flex items-center gap-2 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
      isActive
        ? 'bg-indigo-50 text-indigo-700'
        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
    }`

  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
      <div className="container mx-auto px-4 max-w-6xl">
        <div className="flex items-center justify-between h-16">
          {/* Logo + wordmark */}
          <Link
            href="/"
            className="flex items-center gap-2 hover:opacity-80 transition-opacity"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`${BASE_PATH}/logo.png`} alt="" width={32} height={32} className="w-8 h-8" />
            <span className="text-base font-semibold text-slate-900 tracking-tight">
              Apple Device Policy
            </span>
          </Link>

          {/* Navigation */}
          <nav className="hidden md:flex items-center gap-1">
            {nav.map((item) => {
              const Icon = item.icon
              const isActive = pathname === item.href
              return (
                <Link key={item.name} href={item.href} className={linkClasses(isActive)}>
                  <Icon className="w-4 h-4" />
                  <span>{item.name}</span>
                </Link>
              )
            })}
          </nav>
        </div>

        {/* Mobile Navigation Menu */}
        <div className="md:hidden pb-4">
          <nav className="flex flex-col gap-1">
            {nav.map((item) => {
              const Icon = item.icon
              const isActive = pathname === item.href
              return (
                <Link key={item.name} href={item.href} className={linkClasses(isActive)}>
                  <Icon className="w-4 h-4" />
                  <span>{item.name}</span>
                </Link>
              )
            })}
          </nav>
        </div>
      </div>
    </header>
  )
}
