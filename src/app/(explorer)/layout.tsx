import type { Metadata } from 'next'
import Footer from '@/components/Footer'
import { siteUrl } from '@/lib/site'

interface Props {
  children: React.ReactNode
}

const PAGE_TITLE = 'Apple MDM & DDM Policy Explorer'
const PAGE_DESCRIPTION =
  'Browse and search Apple MDM and DDM policies for iOS, macOS, tvOS, visionOS and watchOS. An interactive reference tool for IT admins managing Apple devices with Microsoft Intune or other MDM solutions.'

export const generateMetadata = (): Metadata => ({
  // Use `absolute` so the root layout's title template doesn't append a
  // redundant " | Apple Device Policy Explorer" suffix.
  title: { absolute: PAGE_TITLE },
  description: PAGE_DESCRIPTION,
  robots: 'index, follow',
  alternates: {
    canonical: siteUrl(),
  },
  openGraph: {
    type: 'website',
    url: siteUrl(),
    siteName: 'Apple Device Policy Explorer',
    title: PAGE_TITLE,
    description: PAGE_DESCRIPTION,
  },
  twitter: {
    card: 'summary_large_image',
    title: PAGE_TITLE,
    description: PAGE_DESCRIPTION,
  },
})

const structuredData = () => ({
  '@context': 'https://schema.org',
  '@type': 'WebApplication',
  name: 'Apple Device Policy Explorer',
  url: siteUrl(),
  description:
    'Interactive explorer for Apple MDM and DDM policies for macOS and iOS, for use with Intune, Jamf, or any MDM solution.',
  applicationCategory: 'DeveloperApplication',
  operatingSystem: ['macOS', 'iOS'],
})

export default function PolicyExplorerLayout({ children }: Props) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData()) }}
      />
      {children}
      <Footer />
    </>
  )
}
