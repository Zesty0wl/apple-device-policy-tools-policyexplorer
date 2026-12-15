/** Every page, API route and asset lives under this path. */
export const BASE_PATH = '/policy-explorer'

/** Public address of the explorer, including the base path, with no trailing slash. Set with SITE_URL. */
export const siteUrl = (): string =>
  (process.env.SITE_URL || `http://localhost:3000${BASE_PATH}`).replace(/\/$/, '')
