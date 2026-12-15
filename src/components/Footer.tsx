import React from 'react'
import Link from 'next/link'
import CacheStatusDisplay from '@/components/CacheStatusDisplay'

export default function Footer() {
  return (
    <footer className="bg-white border-t border-slate-200 mt-12 no-print">
      <div className="container mx-auto px-4 py-8 max-w-6xl">
        <div className="space-y-6">
          {/* Top row: links + attribution */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <nav className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-600">
              <Link href="/" className="hover:text-slate-900 transition-colors">
                Policy Explorer
              </Link>
              <Link href="/for-agents" className="hover:text-slate-900 transition-colors">
                For AI
              </Link>
              <a
                href="https://github.com/apple/device-management"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-slate-900 transition-colors"
              >
                Apple device-management repo
              </a>
            </nav>
          </div>

          {/* Disclaimer */}
          <p className="text-xs text-slate-500 leading-relaxed max-w-3xl">
            Independent tool, <strong className="font-medium text-slate-600">not affiliated with or
            supported by Apple Inc.</strong> Policy data is sourced from Apple&apos;s public{' '}
            <a
              href="https://github.com/apple/device-management"
              target="_blank"
              rel="noopener noreferrer"
              className="text-slate-700 underline underline-offset-2 hover:text-slate-900"
            >
              device-management repository
            </a>
            . Always validate configurations against official Apple documentation before deploying
            to managed devices.
          </p>

          {/* Bottom row: copyright + designed-by + cache status */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-t border-slate-100 pt-4">
            <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:gap-4">
              <p className="text-xs text-slate-400">
                © {new Date().getFullYear()} Apple Device Policy Explorer
              </p>
              <a
                className="bzwrd-credit bzwrd-credit--light"
                href="https://bzwrd.co.uk"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Designed by bzwrd"
              >
                Designed by{' '}
                <span className="bzwrd-credit__wm">
                  bzwrd<span className="bzwrd-credit__caret" aria-hidden="true" />
                </span>
              </a>
            </div>
            <CacheStatusDisplay />
          </div>
        </div>
      </div>
    </footer>
  )
}
