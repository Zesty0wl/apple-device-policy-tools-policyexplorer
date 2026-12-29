'use client'

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="min-h-[60vh] bg-slate-100 px-4 py-16">
      <div role="alert" className="mx-auto max-w-xl rounded-lg border border-slate-300 bg-white p-6 shadow-sm sm:p-8">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">This page couldn’t be loaded</h1>
        <p className="mt-2 leading-7 text-slate-600">This is usually temporary. Please try again in a moment.</p>
        <button type="button" onClick={reset} className="mt-5 min-h-11 rounded-md bg-indigo-600 px-4 text-sm font-medium text-white hover:bg-indigo-700">Try again</button>
      </div>
    </main>
  )
}
