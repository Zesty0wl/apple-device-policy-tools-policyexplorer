// The newer way to do what a deprecated or removed policy does. Apple's files say what is deprecated but not what to use
// instead, so this list is kept by hand. Only add pairs that configure the same feature.
const EQUIVALENTS: Record<string, string[]> = {
  'com.apple.AssetCache.managed': ['content-cache.settings'],
  'com.apple.dnsProxy.managed': ['network.dns-proxy'],
  'com.apple.dnsSettings.managed': ['network.dns-settings'],
  'com.apple.mobiledevice.passwordpolicy': ['passcode.settings'],
  'com.apple.relay.managed': ['network.relay'],
  'com.apple.SoftwareUpdate': ['softwareupdate.settings', 'softwareupdate.enforcement.specific'],
  'com.apple.sso': ['com.apple.extensiblesso(kerberos)'],
  'com.apple.security.FDERecoveryRedirect': ['com.apple.security.FDERecoveryKeyEscrow'],
  'com.apple.apn.managed': ['com.apple.cellular'],
}

export const equivalents = (payloadType: string): string[] => EQUIVALENTS[payloadType] ?? []
