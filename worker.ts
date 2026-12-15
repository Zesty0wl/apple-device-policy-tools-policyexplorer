import { createHash, timingSafeEqual } from 'node:crypto'
// @ts-ignore Made by the build.
import { default as site } from './.open-next/worker.js'
import { refresh } from './src/data/refresh'
import { BASE_PATH } from './src/lib/site'

function authorised(request: Request, token: string | undefined): boolean {
  const given = request.headers.get('authorization')
  if (!given || !token) return false
  const digest = (s: string) => createHash('sha256').update(s).digest()
  return timingSafeEqual(digest(given), digest(`Bearer ${token}`))
}

async function runRefresh(env: CloudflareEnv, force = false) {
  const started = Date.now()
  try {
    const result = await refresh(env.DATA, { force })
    const level = result.failed.length ? 'error' : 'info'
    console[level](JSON.stringify({ message: 'Refresh finished', ms: Date.now() - started, ...result }))
    return result
  } catch (e) {
    // Nothing has been replaced: the site carries on with the data it had.
    console.error(JSON.stringify({ message: 'Refresh failed', ms: Date.now() - started, error: e instanceof Error ? e.message : String(e) }))
    throw e
  }
}

/**
 * Keeps rendered pages, and API answers that allow it, in Cloudflare's cache for a few minutes. Pages hold the whole
 * policy list, so building one takes a few hundred milliseconds. Nothing here depends on who is asking.
 */
async function cached(request: Request, env: CloudflareEnv, ctx: ExecutionContext, render: () => Promise<Response>): Promise<Response> {
  // Next.js sends this header when it wants a page's data and not its HTML.
  if (request.method !== 'GET' || request.headers.has('rsc')) return render()
  const url = new URL(request.url)
  url.searchParams.set('_v', env.VERSION.id) // a new deployment starts with an empty cache
  const key = new Request(url)
  const cache = (caches as unknown as { default: Cache }).default
  const hit = await cache.match(key)
  if (hit) return hit

  const response = await render()
  if (response.headers.get('content-type')?.startsWith('text/html')) {
    response.headers.set('Cache-Control', 'public, max-age=0, s-maxage=300, must-revalidate')
  }
  if (response.status === 200 && response.headers.get('cache-control')?.includes('s-maxage')) {
    ctx.waitUntil(cache.put(key, response.clone()))
  }
  return response
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url)
    // Updates the data now instead of at the next hour. ?force=1 rebuilds branches that haven't changed.
    if (url.pathname === `${BASE_PATH}/admin/refresh`) {
      if (request.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: { Allow: 'POST' } })
      if (!authorised(request, env.ADMIN_TOKEN)) return Response.json({ error: 'Unauthorised' }, { status: 401 })
      try {
        return Response.json(await runRefresh(env, url.searchParams.get('force') === '1'))
      } catch (e) {
        return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 502 })
      }
    }
    return cached(request, env, ctx, async () => {
      const answer: Response = await site.fetch(request, env, ctx)
      const response = new Response(answer.body, answer)
      response.headers.set('X-Content-Type-Options', 'nosniff')
      if (env.NOINDEX === 'true') response.headers.set('X-Robots-Tag', 'noindex')
      return response
    })
  },

  async scheduled(_event, env) {
    await runRefresh(env)
  },
} satisfies ExportedHandler<CloudflareEnv>
