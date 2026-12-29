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
  [['gatekeeper'], [['com.apple.systempolicy.control'], ['com.apple.systempolicy.managed']]],
  [['login items', 'background items'], [['com.apple.servicemanagement']]],
  [['platform sso', 'psso', 'single sign-on'], [['com.apple.extensiblesso']]],
  [['kiosk', 'single app mode'], [['com.apple.app.lock']]],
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
  [['lock screen message', 'login banner', 'login message'], [['com.apple.loginwindow', 'LoginwindowText']]],
  [['camera'], [[RESTRICTIONS, 'allowCamera']]],
  [['bluetooth'], [[RESTRICTIONS, 'allowBluetoothModification']]],
  [['icloud', 'icloud backup'], [[RESTRICTIONS, 'allowCloudBackup']]],
  [['beta updates', 'beta program'], [['softwareupdate.settings', 'Beta']]],
  [['defer updates', 'delay updates', 'deferral'], [['softwareupdate.settings', 'Deferrals'], [RESTRICTIONS, 'enforcedSoftwareUpdateDelay']]],
  [['icloud drive'], [[RESTRICTIONS, 'allowCloudDocumentSync'], [RESTRICTIONS, 'allowCloudDesktopAndDocuments']]],
  [['apple intelligence'], [['intelligence.settings'], [RESTRICTIONS, 'allowWritingTools'], [RESTRICTIONS, 'allowGenmoji'], [RESTRICTIONS, 'allowImagePlayground']]],
  [['private relay'], [[RESTRICTIONS, 'allowCloudPrivateRelay']]],
]
