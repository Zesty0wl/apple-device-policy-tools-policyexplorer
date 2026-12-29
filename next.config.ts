import type { NextConfig } from 'next'
import { initOpenNextCloudflareForDev } from '@opennextjs/cloudflare'
import { BASE_PATH } from './src/lib/site'

const config: NextConfig = {
  basePath: BASE_PATH,
  poweredByHeader: false,
  agentRules: false,
  // Always put titles and descriptions in <head>. By default only known bots get that, and pages here are cached for everyone.
  htmlLimitedBots: /.*/,
  async redirects() {
    return [
      { source: '/', destination: BASE_PATH, basePath: false, permanent: false },
      // How analytics names a policy's page, so its links there work.
      { source: '/detail/:type', destination: '/detail?type=:type', permanent: true },
      // The graph was removed in December 2026.
      { source: '/graph', has: [{ type: 'query', key: 'policy', value: '(?<policy>.+)' }], destination: '/detail?type=:policy', permanent: true },
      { source: '/graph', destination: '/', permanent: true },
    ]
  },
  async rewrites() {
    return [{ source: '/.well-known/openapi.json', destination: '/openapi.json' }]
  },
}

export default config

// Gives `next dev` the bindings in wrangler.jsonc, with local storage.
initOpenNextCloudflareForDev()
