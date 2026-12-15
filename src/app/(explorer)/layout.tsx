import type { Metadata } from 'next'
import { ChevronRight } from 'lucide-react'
import Footer from '@/components/Footer'
import { siteUrl } from '@/lib/site'

interface Props {
  children: React.ReactNode
}

const PAGE_TITLE = 'Apple MDM & DDM Policy Explorer'
const PAGE_DESCRIPTION =
  'Browse and search Apple MDM and DDM policies for macOS and iOS. An interactive reference tool for IT admins managing Apple devices with Microsoft Intune or other MDM solutions.'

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

const POLICY_CATEGORIES: string[] = [
  'Configuration Profile',
  'Declarative Configuration',
  'Declarative Activation',
  'Declarative Asset',
  'Declarative Management',
]

// A curated, static reference list of commonly used Apple MDM payload
// types and DDM declaration types. Rendered server-side so search engines
// can index these keys without executing JavaScript.
const COMMON_POLICY_KEYS: Array<{ key: string; description: string }> = [
  { key: 'com.apple.wifi.managed', description: 'Wi-Fi network configuration' },
  { key: 'com.apple.vpn.managed', description: 'VPN configuration' },
  { key: 'com.apple.applicationaccess', description: 'App and feature restrictions' },
  { key: 'com.apple.security.pkcs1', description: 'Certificate (PKCS#1) payload' },
  { key: 'com.apple.security.pkcs12', description: 'Identity certificate (PKCS#12) payload' },
  { key: 'com.apple.security.scep', description: 'SCEP certificate enrolment' },
  { key: 'com.apple.mail.managed', description: 'Mail account configuration' },
  { key: 'com.apple.eas.account', description: 'Exchange ActiveSync account' },
  { key: 'com.apple.MCX', description: 'Managed Client (macOS) preferences' },
  { key: 'com.apple.MCX.FileVault2', description: 'FileVault 2 disk encryption' },
  { key: 'com.apple.dock', description: 'macOS Dock configuration' },
  { key: 'com.apple.screensaver', description: 'Screensaver configuration' },
  { key: 'com.apple.loginwindow', description: 'macOS login window configuration' },
  { key: 'com.apple.systempolicy.managed', description: 'Gatekeeper / system policy' },
  { key: 'com.apple.systempreferences', description: 'System Preferences pane restrictions' },
  { key: 'com.apple.SoftwareUpdate', description: 'Software update behaviour' },
  { key: 'com.apple.TCC.configuration-profile-policy', description: 'Privacy Preferences Policy Control (PPPC)' },
  { key: 'com.apple.notificationsettings', description: 'Per-app notification settings' },
  { key: 'com.apple.webcontent-filter', description: 'Web content filter' },
  { key: 'com.apple.dnsSettings.managed', description: 'DNS settings (DoH / DoT)' },
  { key: 'com.apple.relay.managed', description: 'Network relay configuration' },
  { key: 'com.apple.extensiblesso', description: 'Extensible Single Sign-On' },
  { key: 'com.apple.configuration.passcode.settings', description: 'DDM: passcode policy' },
  { key: 'com.apple.configuration.softwareupdate.enforcement.specific', description: 'DDM: enforced software update' },
  { key: 'com.apple.configuration.services.configuration-files', description: 'DDM: service configuration files' },
  { key: 'com.apple.configuration.management.status-subscriptions', description: 'DDM: status subscriptions' },
  { key: 'com.apple.activation.simple', description: 'DDM: simple activation predicate' },
  { key: 'com.apple.management.organization-info', description: 'DDM: organization information' },
]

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
      {/*
        Compact, server-rendered SEO content. The heading and description are
        always present in the HTML for crawlers; the fuller reference
        (categories + common keys) lives inside a collapsed <details> element
        so it stays indexable without cluttering the page.
      */}
      <section
        aria-label="About the Apple MDM & DDM Policy Explorer"
        className="bg-slate-50 border-t border-slate-200 no-print"
      >
        <div className="container mx-auto px-4 py-8 max-w-6xl">
          <h1 className="text-lg font-semibold text-slate-900 mb-2">
            Apple MDM &amp; DDM Policy Explorer
          </h1>
          <p className="text-sm text-slate-600 max-w-3xl">
            Explore the full catalogue of Apple Mobile Device Management (MDM)
            and Declarative Device Management (DDM) policies for macOS and iOS.
            Search, filter, and reference policy keys for use with Microsoft
            Intune, Jamf, or any standards-compliant MDM solution.
          </p>

          <details className="group mt-4">
            <summary className="inline-flex items-center gap-1 cursor-pointer select-none text-sm font-medium text-slate-500 hover:text-slate-700 list-none [&::-webkit-details-marker]:hidden">
              <ChevronRight className="w-4 h-4 transition-transform group-open:rotate-90" />
              Reference: policy categories &amp; common keys
            </summary>

            <div className="mt-4 space-y-6">
              <div>
                <h2 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">
                  Policy categories
                </h2>
                <ul className="flex flex-wrap gap-2">
                  {POLICY_CATEGORIES.map((category) => (
                    <li
                      key={category}
                      className="text-sm text-slate-700 bg-white border border-slate-200 rounded-full px-3 py-1"
                    >
                      {category}
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h2 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">
                  Common policy keys
                </h2>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-sm">
                  {COMMON_POLICY_KEYS.map(({ key, description }) => (
                    <li key={key} className="text-slate-700">
                      <code className="text-slate-900 bg-white border border-slate-200 rounded px-1.5 py-0.5 text-xs">
                        {key}
                      </code>
                      <span className="text-slate-600"> &ndash; {description}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </details>
        </div>
      </section>
      <Footer />
    </>
  )
}
