import { Suspense } from 'react'
import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import Footer from '@/components/Footer'
import Header from '@/components/Header'
import PageViews from '@/components/PageViews'
import { siteUrl } from '@/lib/site'
import './globals.css'

const asset = (path: string) => `${siteUrl()}${path}`

const inter = Inter({ subsets: ['latin'] })

export const generateMetadata = (): Metadata => ({
  title: {
    default: 'Apple Device Policy Explorer - Explore Apple MDM and DDM Policies',
    template: '%s | Apple Device Policy Explorer'
  },
  description: 'Browse and explore Apple device management policies for iOS, macOS, tvOS, watchOS, and visionOS. Settings, requirements and samples for MDM and DDM (Declarative Device Management).',
  keywords: [
    'Apple MDM', 'Apple Device Management', 'Apple Policies', 'iOS MDM', 'macOS MDM',
    'tvOS MDM', 'watchOS MDM', 'visionOS MDM', 'DDM', 'Declarative Device Management',
    'Mobile Device Management', 'Configuration Profile', 'Apple Policy Explorer',
    'Apple Enterprise', 'Apple Business Manager', 'Apple School Manager',
    'Device Configuration', 'Apple Documentation'
  ],
  authors: [{ name: 'Neil Johnson' }],
  creator: 'Neil Johnson',
  publisher: 'Apple Device Policy Explorer',
  robots: 'index, follow',
  alternates: {
    canonical: siteUrl()
  },
  openGraph: {
    type: 'website',
    locale: 'en_GB',
    url: siteUrl(),
    siteName: 'Apple Device Policy Explorer',
    title: 'Apple Device Policy Explorer - Explore Apple MDM and DDM Policies',
    description: 'Browse and explore Apple device management policies for iOS, macOS, tvOS, watchOS, and visionOS. Settings, requirements and samples for MDM and DDM.',
    images: [
      {
        url: asset('/og-image.png'),
        width: 1200,
        height: 630,
        alt: 'Apple Device Policy Explorer',
        type: 'image/png'
      }
    ]
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Apple Device Policy Explorer - Explore Apple MDM and DDM Policies',
    description: 'Browse and explore Apple device management policies for iOS, macOS, tvOS, watchOS, and visionOS.',
    images: [asset('/og-image.png')]
  },
  icons: {
    icon: [
      {
        url: asset('/favicon.ico'),
        type: 'image/x-icon',
        sizes: '16x16 32x32 48x48'
      },
      {
        url: asset('/icon.png'),
        type: 'image/png',
        sizes: '32x32'
      },
      {
        url: asset('/logo.png'),
        type: 'image/png',
        sizes: '192x192'
      }
    ],
    apple: [
      {
        url: asset('/apple-touch-icon.png'),
        type: 'image/png',
        sizes: '180x180'
      }
    ],
    shortcut: asset('/favicon.ico')
  },
  manifest: asset('/manifest.json')
})

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    "name": "Apple Device Policy Explorer",
    "url": siteUrl(),
    "description": "Browse and explore Apple device management policies for iOS, macOS, tvOS, watchOS, and visionOS. Settings, requirements and samples for MDM and DDM (Declarative Device Management).",
    "applicationCategory": "BusinessApplication",
    "operatingSystem": "Web Browser",
    "offers": {
      "@type": "Offer",
      "price": "0",
      "priceCurrency": "USD"
    },
    "creator": {
      "@type": "Person",
      "name": "Neil Johnson"
    },
    "keywords": "Apple MDM, Apple Device Management, iOS MDM, macOS MDM, tvOS MDM, watchOS MDM, visionOS MDM, DDM, Declarative Device Management, Mobile Device Management, Configuration Profile, Apple Policy Explorer"
  }

  return (
    <html lang="en">
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
        />
        {/* Discovery hints for AI agents: overview + machine-readable API contract */}
        <link rel="alternate" type="text/markdown" href={asset('/llms.txt')} title="LLM/agent overview" />
        <link rel="alternate" type="application/json" href={asset('/openapi.json')} title="OpenAPI 3.1 spec" />
        {/* Quick Web Analytics, if it's configured. PageViews records the pages (data-manual). */}
        {process.env.QWA_SITE && process.env.QWA_SCRIPT_URL && (
          <script defer src={process.env.QWA_SCRIPT_URL} data-site={process.env.QWA_SITE} data-manual="" data-analytics=""></script>
        )}
      </head>
      <body className={inter.className}>
        <Suspense><PageViews /></Suspense>
        {/* Header with logo and navigation */}
        <Header />
        
        {/* Main content */}
        <div id="content" tabIndex={-1} className="outline-none">{children}</div>
        <Footer />
      </body>
    </html>
  )
}
