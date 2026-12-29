// Apple's rule (docs/schema.md in their repository): a key inherits the platform details of whatever contains it, and
// its own `supportedOS` then replaces individual values. A platform is unsupported only if it's missing from the policy
// itself or marked "n/a".

export const PLATFORMS = ['iOS', 'macOS', 'tvOS', 'visionOS', 'watchOS'] as const
export type Platform = (typeof PLATFORMS)[number]
export type PlatformDetails = Record<string, any>
export type SupportedOS = { [os: string]: PlatformDetails | undefined } | undefined

export type Mode = 'allowed' | 'required' | 'forbidden' | 'ignored'

export interface Availability {
  os: Platform
  introduced: string
  deprecated?: string
  removed?: string
  /** Only works on supervised devices. */
  supervised: boolean
  /** False if it can only be delivered by a device management service. Undefined for declarations. */
  manualInstall?: boolean
  /** Declarations only: the kinds of enrolment that can use it. */
  enrollments?: string[]
  /** Declarations only: system, user or both. */
  scopes?: string[]
  /** Profiles only. */
  channels?: string[]
  userEnrollment?: Mode
  sharedIPad?: Mode
  automatedEnrollment: boolean
  userApproved: boolean
  /** Only one copy can be on a device. Profiles only. */
  single: boolean
}

const isDetails = (value: unknown): value is PlatformDetails => !!value && typeof value === 'object'
const version = (value: unknown): string | undefined => (value && value !== 'n/a' ? String(value) : undefined)

/** Applies a key's own platform details to the ones it inherits. */
export function inheritSupport(parent: SupportedOS, own: SupportedOS): SupportedOS {
  if (!own) return parent
  const result: SupportedOS = { ...parent }
  for (const [os, details] of Object.entries(own)) {
    if (isDetails(details)) result[os] = { ...result[os], ...details }
  }
  return result
}

/** The platforms something works on, and what each one needs. */
export function availability(support: SupportedOS): Availability[] {
  return PLATFORMS.flatMap(os => {
    const d = support?.[os]
    const introduced = isDetails(d) ? version(d.introduced) : undefined
    if (!isDetails(d) || !introduced) return []
    const enrollments = Array.isArray(d['allowed-enrollments']) ? d['allowed-enrollments'] as string[] : undefined
    const channels = [d.devicechannel && 'device', d.userchannel && 'user'].filter(Boolean) as string[]
    return [{
      os,
      introduced,
      deprecated: version(d.deprecated),
      removed: version(d.removed),
      supervised: d.supervised === true || (enrollments?.length === 1 && enrollments[0] === 'supervised'),
      manualInstall: typeof d.allowmanualinstall === 'boolean' ? d.allowmanualinstall : undefined,
      enrollments,
      scopes: Array.isArray(d['allowed-scopes']) ? d['allowed-scopes'] : undefined,
      channels: channels.length ? channels : undefined,
      userEnrollment: d.userenrollment?.mode,
      // Declarations list the scopes allowed on Shared iPad. An empty list means none.
      sharedIPad: d.sharedipad?.mode ?? (Array.isArray(d.sharedipad?.['allowed-scopes']) ? (d.sharedipad['allowed-scopes'].length ? 'allowed' : 'forbidden') : undefined),
      automatedEnrollment: d.requiresdep === true,
      userApproved: d.userapprovedmdm === true,
      single: d.multiple === false,
    }]
  })
}
