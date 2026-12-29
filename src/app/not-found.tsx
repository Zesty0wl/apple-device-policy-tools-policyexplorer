import type { Metadata } from 'next'
import Link from 'next/link'
import NotFoundEvent from '@/components/NotFoundEvent'

export const metadata: Metadata = { title: { absolute: 'Page not found | Apple Device Policy Explorer' }, robots: 'noindex' }

export default function NotFound() {
  return (
    <>
      <NotFoundEvent />
      <main className="min-h-[60vh] bg-slate-100 px-4 py-16">
        <div className="mx-auto max-w-xl rounded-lg border border-slate-300 bg-white p-6 shadow-sm sm:p-8">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Page not found</h1>
          <p className="mt-2 leading-7 text-slate-600">Apple may have renamed or removed this policy, or the address may be wrong. Try searching for its name, or part of its identifier.</p>
          <form action="/policy-explorer" className="mt-5 flex gap-2">
            <input type="search" name="search" aria-label="Search policies and settings" placeholder="Search policies and settings" className="min-h-11 min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-3 text-base text-slate-900 placeholder:text-slate-500" />
            <button type="submit" className="min-h-11 rounded-md bg-indigo-600 px-4 text-sm font-medium text-white hover:bg-indigo-700">Search</button>
          </form>
          <Link href="/" className="mt-4 inline-block text-sm font-medium text-indigo-700 underline underline-offset-2 hover:text-indigo-900">See all policies</Link>
        </div>
      </main>
    </>
  )
}
