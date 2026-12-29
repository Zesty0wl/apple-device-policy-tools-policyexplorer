import type { Metadata } from 'next'
import Footer from '@/components/Footer'
import { pageMetadata } from '@/lib/pageMetadata'

export const generateMetadata = (): Metadata => pageMetadata({
  title: 'Apple MDM & DDM Policy Explorer',
  description: 'Search every Apple MDM payload and DDM declaration for iOS, macOS, tvOS, visionOS and watchOS: settings, allowed values, requirements and samples, for Intune, Jamf or any other management service.',
})

export default function PolicyExplorerLayout({ children }: { children: React.ReactNode }) {
  return <>{children}<Footer /></>
}
