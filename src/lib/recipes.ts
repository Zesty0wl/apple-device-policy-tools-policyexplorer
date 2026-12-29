import type { PolicyKey } from './policyTypes'

// Ready-made samples for the policies people deploy most, where the required settings alone would do little or nothing.
// One is shown only while every key in it is still in Apple's definition.

/** Stands for a UUID. The browser swaps each number for a new one, so the same number is the same UUID. */
export const uuid = (n: number) => `UUID-GOES-HERE-${n}`

type Values = Record<string, unknown>
export interface Recipe {
  name: string
  note: string
  values: Values
  /** Other payloads the profile needs. */
  alongside?: Array<Values & { PayloadType: string; PayloadUUID: string; PayloadDisplayName: string }>
}
/** Base64 data, which profiles mark as such. */
export class Base64 { constructor(readonly text: string) {} toJSON() { return this.text } }
const CERTIFICATE = new Base64('UkVQTEFDRQ==')

const TEAM = 'ABCDE12345'
const APP = 'com.example.app'

const RECIPES: Record<string, Recipe[]> = {
  'com.apple.TCC.configuration-profile-policy': [{
    name: 'Full disk access for an app',
    note: 'Get the code requirement with codesign -dr - /path/to/App.app, and leave out “designated => ”. Many other permissions work the same way under their own key, but not all: a profile can only deny the camera, microphone, screen recording and input monitoring (ListenEvent), and Apple events also need the three AEReceiver settings.',
    values: { Services: { SystemPolicyAllFiles: [{ Identifier: APP, IdentifierType: 'bundleID', CodeRequirement: 'REPLACE', Allowed: true }] } },
  }, {
    name: 'Let people allow screen recording',
    note: 'A profile can’t turn on screen recording. This lets someone who isn’t an administrator turn it on for one app, in System Settings. Get the code requirement with codesign -dr - /path/to/App.app, and leave out “designated => ”.',
    values: { Services: { ScreenCapture: [{ Identifier: APP, IdentifierType: 'bundleID', CodeRequirement: 'REPLACE', Authorization: 'AllowStandardUserToSetSystemService' }] } },
  }],
  'com.apple.system-extension-policy': [{
    name: 'Allow one app’s extension',
    note: 'The key is the developer’s Team ID and the list holds bundle IDs of extensions, not of the app. On a Mac that has it installed, systemextensionsctl list shows both. Security software often needs full disk access too, which is a separate Privacy Preferences Policy Control payload.',
    values: { AllowedSystemExtensions: { [TEAM]: ['com.example.app.extension'] } },
  }],
  'com.apple.syspolicy.kernel-extension-policy': [{
    name: 'Allow one developer',
    note: 'Allows every kernel extension signed by this Team ID, and stops people approving any others, because AllowUserOverrides is false unless you set it. New extensions load after a restart, and a Mac with Apple silicon must first be set to Reduced Security. Use system extensions instead where the developer offers one.',
    values: { AllowedTeamIdentifiers: [TEAM] },
  }],
  'com.apple.wifi.managed': [
    {
      name: 'Shared password',
      note: 'Joins a network that has one password for everyone.',
      values: { SSID_STR: 'REPLACE', EncryptionType: 'WPA2', Password: 'REPLACE', AutoJoin: true },
    },
    {
      name: 'Certificate (EAP-TLS)',
      note: 'PayloadCertificateUUID points to the device’s own certificate with its private key: PKCS #12 here, or SCEP or ACME. PayloadCertificateAnchorUUID points to the certificate authority that signed the network server’s certificate. Each must match the PayloadUUID of a payload in the same profile. To connect a Mac before anyone logs in, add SetupModes, a list containing System.',
      values: {
        SSID_STR: 'REPLACE', EncryptionType: 'WPA2', AutoJoin: true, PayloadCertificateUUID: uuid(3),
        EAPClientConfiguration: { AcceptEAPTypes: [13], PayloadCertificateAnchorUUID: [uuid(4)], TLSTrustedServerNames: ['radius.example.com'] },
      },
      alongside: [
        { PayloadType: 'com.apple.security.pkcs12', PayloadUUID: uuid(3), PayloadDisplayName: 'Device certificate', PayloadContent: CERTIFICATE, Password: 'REPLACE' },
        { PayloadType: 'com.apple.security.root', PayloadUUID: uuid(4), PayloadDisplayName: 'Certificate authority', PayloadContent: CERTIFICATE },
      ],
    },
  ],
  'com.apple.configuration.passcode.settings': [{
    name: 'Six-digit passcode',
    note: 'Requires at least six digits. Letters are allowed but not needed.',
    values: { RequirePasscode: true, MinimumLength: 6 },
  }],
  'com.apple.mobiledevice.passwordpolicy': [{
    name: 'Six-digit passcode',
    note: 'Requires at least six digits, and locks the screen after five minutes. Letters are allowed but not needed.',
    values: { forcePIN: true, minLength: 6, maxInactivity: 5 },
  }],
  'com.apple.configuration.softwareupdate.enforcement.specific': [{
    name: 'Require a version by a deadline',
    note: 'The deadline is in the device’s own time zone. If it hasn’t updated by then, it restarts and installs the update. Change both values, and use a version Apple still offers for the device, or nothing installs.',
    values: { TargetOSVersion: '27.2', TargetLocalDateTime: '2027-01-31T18:00:00' },
  }],
  'com.apple.configuration.softwareupdate.settings': [
    { name: 'Delay updates on iPhone and iPad', note: 'Hides updates for 30 days after Apple releases them. The device must be supervised.', values: { Deferrals: { CombinedPeriodInDays: 30 } } },
    { name: 'Delay updates on Mac', note: 'Hides major upgrades for 60 days, and other updates for 14. The Mac must be supervised.', values: { Deferrals: { MajorPeriodInDays: 60, MinorPeriodInDays: 14, SystemPeriodInDays: 14 } } },
  ],
  'com.apple.MCX.FileVault2': [{
    name: 'Turn on at next login, and escrow the key',
    note: 'Turns on FileVault the next time someone logs in, without letting them put it off. They never see the recovery key, so don’t remove the escrow payload: without it nobody has the key. The certificate encrypts the key, and your device management service usually supplies it. The service must be user approved on the Mac.',
    values: { Enable: 'On', Defer: true, DeferForceAtUserLoginMaxBypassAttempts: 0, UseRecoveryKey: true, ShowRecoveryKey: false },
    alongside: [
      { PayloadType: 'com.apple.security.FDERecoveryKeyEscrow', PayloadUUID: uuid(3), PayloadDisplayName: 'Recovery key escrow', Location: 'REPLACE with who keeps the key', EncryptCertPayloadUUID: uuid(4) },
      { PayloadType: 'com.apple.security.pkcs1', PayloadUUID: uuid(4), PayloadDisplayName: 'Escrow certificate', PayloadContent: CERTIFICATE },
    ],
  }],
  'com.apple.security.firewall': [{
    name: 'Turn on the firewall',
    note: 'Also stops the Mac answering pings and connection attempts to closed ports.',
    values: { EnableFirewall: true, EnableStealthMode: true },
  }],
  'com.apple.systempolicy.control': [{
    name: 'App Store and known developers',
    note: 'Keeps Gatekeeper on, and allows notarised apps from outside the App Store.',
    values: { EnableAssessment: true, AllowIdentifiedDevelopers: true },
  }],
  'com.apple.applicationaccess': [{
    name: 'Block AirDrop and erasing',
    note: 'Two common restrictions, as an example. On iPhone and iPad both need supervision. Add any others you want from the list below.',
    values: { allowAirDrop: false, allowEraseContentAndSettings: false },
  }],
}

/** Wired networks. Each payload is for a different port, and Apple gives their settings only in notes. */
export const ETHERNET: Record<string, string> = Object.fromEntries(
  ['FirstActive', 'First', 'Global', 'SecondActive', 'Second', 'ThirdActive', 'Third'].map(port => [`com.apple.${port.toLowerCase()}ethernet.managed`, `${port}Ethernet`]),
)
for (const [identifier, port] of Object.entries(ETHERNET)) {
  const wifi = RECIPES['com.apple.wifi.managed']![1]!
  const { PayloadCertificateUUID, EAPClientConfiguration } = wifi.values
  RECIPES[identifier] = [{ ...wifi, note: `${wifi.note.replace(/ To connect a Mac.*$/, '')} It connects before anyone logs in, because SetupModes is System unless you set it. The settings inside EAPClientConfiguration are the ones on the Wi-Fi page.`, values: { Interface: port, PayloadCertificateUUID, EAPClientConfiguration } }]
}

/** True if every key is one Apple defines. "ANY" in a definition stands for a name of your own. */
function fits(value: unknown, keys: PolicyKey[] | undefined): boolean {
  if (Array.isArray(value)) return value.every(v => typeof v !== 'object' || fits(v, keys?.[0]?.subkeys))
  if (!value || typeof value !== 'object' || value instanceof Base64) return true
  return Object.entries(value).every(([name, v]) => {
    const key = keys?.find(k => k.key === name) ?? keys?.find(k => k.key === 'ANY')
    if (!key) return false
    const anything = key.key === 'ANY' && !key.subkeys?.length // Apple describes these only in notes
    return anything || typeof v !== 'object' || fits(v, key.subkeys)
  })
}

export const recipes = (identifier: string, keys: PolicyKey[] | undefined): Recipe[] =>
  (RECIPES[identifier] ?? []).filter(r => fits(r.values, keys))
