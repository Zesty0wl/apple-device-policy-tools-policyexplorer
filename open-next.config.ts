import { defineCloudflareConfig } from '@opennextjs/cloudflare'

// Every page is rendered on request from R2, so there's no incremental cache to set up.
export default defineCloudflareConfig()
