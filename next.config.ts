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
    return [{ source: '/', destination: BASE_PATH, basePath: false, permanent: false }]
  },
  async rewrites() {
    return [{ source: '/.well-known/openapi.json', destination: '/openapi.json' }]
  },
}

export default config

// Gives `next dev` the bindings in wrangler.jsonc, with local storage.
initOpenNextCloudflareForDev()
