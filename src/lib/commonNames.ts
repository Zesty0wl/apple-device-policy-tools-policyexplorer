const RESTRICTIONS = 'com.apple.applicationaccess'
const PPPC = 'com.apple.TCC.configuration-profile-policy'
const PASSCODE = 'passcode.settings'
const OLD_PASSCODE = 'com.apple.mobiledevice.passwordpolicy'
const ENFORCE = 'softwareupdate.enforcement.specific'

/** What admins call things, where Apple's definitions use another name. A target is a policy, or a setting in one. */
export const COMMON_NAMES: Array<[phrases: string[], targets: Array<[payloadType: string, key?: string]>]> = [
  [['pppc', 'tcc', 'privacy permissions'], [[PPPC]]],
  [['full disk access', 'fda'], [[PPPC, 'Services.SystemPolicyAllFiles']]],
  [['screen recording permission', 'screen recording'], [[PPPC, 'Services.ScreenCapture']]],
  [['accessibility permission'], [[PPPC, 'Services.Accessibility']]],
  [['kext', 'kernel extension'], [['com.apple.syspolicy.kernel-extension-policy']]],
  [['system extension', 'sysext'], [['com.apple.system-extension-policy']]],
  [['gatekeeper', 'notarisation', 'notarization'], [['com.apple.systempolicy.control'], ['com.apple.systempolicy.managed']]],
  [['login items', 'background items'], [['com.apple.servicemanagement']]],
  [['platform sso', 'psso', 'sso', 'single sign-on'], [['extensible-sso'], ['com.apple.extensiblesso'], ['com.apple.extensiblesso(kerberos)']]],
  [['kiosk', 'kiosk mode', 'single app mode', 'guided access'], [['com.apple.app.lock']]],
  [['disk encryption', 'filevault'], [['com.apple.MCX.FileVault2'], ['com.apple.security.FDERecoveryKeyEscrow']]],
  [['password policy', 'pin code', 'pin', 'digit pin'], [[PASSCODE], [OLD_PASSCODE]]],
  [['password length', 'passcode length', 'pin code length', 'pin length'], [[PASSCODE, 'MinimumLength'], [OLD_PASSCODE, 'minLength']]],
  [['screen lock timeout', 'auto-lock', 'idle timeout'], [[PASSCODE, 'MaximumInactivityInMinutes'], [OLD_PASSCODE, 'maxInactivity'], ['com.apple.screensaver', 'idleTime']]],
  [['os update', 'software update', 'forced update', 'macos update', 'ios update', 'update deadline', 'os update deadline', 'update enforcement'], [[ENFORCE], ['softwareupdate.settings']]],
  [['minimum os version', 'minimum os', 'force os version'], [[ENFORCE, 'TargetOSVersion']]],
  [['app store', 'app installation', 'install apps'], [[RESTRICTIONS, 'allowAppInstallation']]],
  [['sideloading', 'alternative app store'], [[RESTRICTIONS, 'allowMarketplaceAppInstallation']]],
  [['erase', 'factory reset', 'wipe'], [[RESTRICTIONS, 'allowEraseContentAndSettings']]],
  [['usb', 'usb accessories'], [[RESTRICTIONS, 'allowUSBRestrictedMode'], [RESTRICTIONS, 'allowFilesUSBDriveAccess'], ['diskmanagement.settings', 'Restrictions.ExternalStorage']]],
  [['external drive', 'usb drive', 'usb storage', 'removable media'], [['diskmanagement.settings', 'Restrictions.ExternalStorage'], [RESTRICTIONS, 'allowFilesUSBDriveAccess']]],
  [['chatgpt', 'third-party ai'], [[RESTRICTIONS, 'allowExternalIntelligenceIntegrations'], ['external-intelligence.settings']]],
  [['screenshot', 'screen capture'], [[RESTRICTIONS, 'allowScreenShot']]],
  [['lock screen message', 'login banner', 'login message', 'login window message'], [['com.apple.loginwindow', 'LoginwindowText'], ['com.apple.shareddeviceconfiguration']]],
  [['camera'], [[RESTRICTIONS, 'allowCamera']]],
  [['bluetooth'], [[RESTRICTIONS, 'allowBluetoothModification']]],
  [['icloud', 'icloud backup'], [[RESTRICTIONS, 'allowCloudBackup']]],
  [['per app vpn', 'per-app vpn', 'app vpn'], [['com.apple.vpn.managed.applayer'], ['com.apple.vpn.managed.appmapping']]],
  [['certificate', 'cert', 'client certificate'], [['com.apple.security.root'], ['com.apple.security.pkcs12'], ['com.apple.security.scep'], ['com.apple.security.acme'], ['com.apple.security.pem'], ['com.apple.security.pkcs1'], ['com.apple.ADCertificate.managed']]],
  [['radius', 'eap-tls', 'eap', '802.1x', 'enterprise wifi'], [['com.apple.wifi.managed', 'EAPClientConfiguration'], ['com.apple.firstactiveethernet.managed'], ['com.apple.globalethernet.managed']]],
  [['auto login', 'automatic login'], [['com.apple.loginwindow', 'DisableFDEAutoLogin']]],
  [['ethernet certificate', 'wired network', 'wired 802.1x', 'ethernet'], [['com.apple.firstactiveethernet.managed'], ['com.apple.globalethernet.managed']]],
  [['dns', 'encrypted dns', 'dns over https', 'doh'], [['network.dns-settings'], ['com.apple.dnsSettings.managed'], ['network.dns-proxy']]],
  [['proxy', 'web proxy', 'http proxy'], [['com.apple.proxy.http.global'], ['com.apple.SystemConfiguration']]],
  [['sudo', 'sudoers', 'ssh', 'sshd config'], [['services.configuration-files']]],
  [['rapid security response', 'background security improvement'], [['softwareupdate.settings', 'RapidSecurityResponse']]],
  [['ntp', 'time server'], [['com.apple.MCX(TimeServer)']]],
  [['beta updates', 'beta program'], [['softwareupdate.settings', 'Beta']]],
  [['defer updates', 'delay updates', 'deferral'], [['softwareupdate.settings', 'Deferrals'], [RESTRICTIONS, 'enforcedSoftwareUpdateDelay']]],
  [['icloud drive'], [[RESTRICTIONS, 'allowCloudDocumentSync'], [RESTRICTIONS, 'allowCloudDesktopAndDocuments']]],
  [['apple intelligence', 'ai'], [['intelligence.settings'], [RESTRICTIONS, 'allowWritingTools'], [RESTRICTIONS, 'allowGenmoji'], [RESTRICTIONS, 'allowImagePlayground']]],
  [['private relay'], [[RESTRICTIONS, 'allowCloudPrivateRelay']]],
]

/** Things people look for that no profile or declaration sets, so finding nothing isn't a mistake. */
const NOT_POLICIES: Array<[phrase: RegExp, reason: string]> = [
  [/activation ?lock/i, 'No profile or declaration sets Activation Lock. Your device management service controls it on supervised devices.'],
  [/stolen device/i, 'No profile or declaration sets Stolen Device Protection. People turn it on themselves in Settings.'],
  [/lost mode|remote (lock|wipe)/i, 'This is a command that your device management service sends, not a profile or declaration.'],
]
export const notAPolicy = (term: string): string | undefined => NOT_POLICIES.find(([phrase]) => phrase.test(term))?.[1]
