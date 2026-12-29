import { Smartphone, Monitor, Tv, Watch, Globe } from 'lucide-react'

export { compareVersions } from './versions'

/**
 * OS platform icons (Lucide React components)
 */
export const OS_ICONS = {
  iOS: Smartphone,
  macOS: Monitor,
  tvOS: Tv,
  watchOS: Watch,
  visionOS: Globe
} as const

/**
 * OS platform color classes for badges/pills.
 *
 * Monochrome by design: in the graphite UI, colour is reserved for meaningful
 * status (New / Deprecated). OS pills are neutral so they read as quiet
 * metadata rather than competing for attention.
 */
export const OS_COLORS = {
  iOS: 'bg-slate-50 text-slate-600 border-slate-200',
  macOS: 'bg-slate-50 text-slate-600 border-slate-200',
  tvOS: 'bg-slate-50 text-slate-600 border-slate-200',
  watchOS: 'bg-slate-50 text-slate-600 border-slate-200',
  visionOS: 'bg-slate-50 text-slate-600 border-slate-200'
} as const

/**
 * List of supported Apple OS platforms
 */
export const SUPPORTED_OS = ['iOS', 'macOS', 'tvOS', 'watchOS', 'visionOS'] as const
export type SupportedOS = typeof SUPPORTED_OS[number]

/** Apple writes some titles as "Passcode:Settings". */
export const displayTitle = (title: string): string => title.replace(/:(?=\S)/g, ': ')

/** Next.js gives a list when an address repeats a parameter. Keep the first of each. */
export const firstValues = <K extends string>(params: Partial<Record<K, string | string[]>>): Partial<Record<K, string>> =>
  Object.fromEntries(Object.entries(params).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])) as Partial<Record<K, string>>
