import type { Metadata } from 'next'
import { siteUrl } from './site'

/** A page's title, description, address and social card. A page that sets `openGraph` itself loses the site's picture. */
export function pageMetadata({ title, description, path = '', type = 'website' }: { title: string; description: string; path?: string; type?: 'website' | 'article' }): Metadata {
  const url = siteUrl() + path
  const image = `${siteUrl()}/og-image.png`
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type, siteName: 'Apple Device Policy Explorer', locale: 'en_GB', images: [{ url: image, width: 1200, height: 630, alt: 'Apple Device Policy Explorer', type: 'image/png' }] },
    twitter: { card: 'summary_large_image', title, description, images: [image] },
  }
}
