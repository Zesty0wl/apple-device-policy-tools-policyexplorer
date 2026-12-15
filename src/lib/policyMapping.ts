// Policy name mapping for Apple device management policies
// Handles cases where payload types don't match file names exactly

export interface PolicyMapping {
  payloadType: string
  fileName: string
  title?: string
}

// Known mappings for problematic policies
export const POLICY_MAPPINGS: PolicyMapping[] = [
  // MCX policies have specific parenthetical naming - using filename as payloadType
  { payloadType: 'com.apple.MCX(Accounts)', fileName: 'com.apple.MCX(Accounts)', title: 'Accounts' },
  { payloadType: 'com.apple.MCX(WiFi)', fileName: 'com.apple.MCX(WiFi)', title: 'Wi-Fi Managed Settings' },
  { payloadType: 'com.apple.MCX(EnergySaver)', fileName: 'com.apple.MCX(EnergySaver)', title: 'Energy Saver' },
  { payloadType: 'com.apple.MCX(Mobility)', fileName: 'com.apple.MCX(Mobility)', title: 'Mobile Accounts' },
  { payloadType: 'com.apple.MCX(Mobililty)', fileName: 'com.apple.MCX(Mobility)', title: 'Mobile Accounts' },
  { payloadType: 'com.apple.MCX(TimeServer)', fileName: 'com.apple.MCX(TimeServer)', title: 'Time Server' },
  { payloadType: 'com.apple.MCX(TimeMachine)', fileName: 'com.apple.MCX.TimeMachine', title: 'Time Machine' },
  
  // Legacy mappings for backward compatibility
  { payloadType: 'com.apple.MCX', fileName: 'com.apple.MCX(Accounts)', title: 'Accounts' },
  { payloadType: 'com.apple.MCX.accounts', fileName: 'com.apple.MCX(Accounts)', title: 'Accounts' },
  { payloadType: 'com.apple.MCX.energysaver', fileName: 'com.apple.MCX(EnergySaver)', title: 'Energy Saver' },
  { payloadType: 'com.apple.MCX.filevault2', fileName: 'com.apple.MCX.FileVault2', title: 'FDE FileVault' },
  { payloadType: 'com.apple.MCX.mobility', fileName: 'com.apple.MCX(Mobility)', title: 'Mobile Accounts' },
  { payloadType: 'com.apple.MCX.timeserver', fileName: 'com.apple.MCX(TimeServer)', title: 'Time Server' },
  { payloadType: 'com.apple.MCX.wifi', fileName: 'com.apple.MCX(WiFi)', title: 'Wi-Fi Managed Settings' },
  { payloadType: 'com.apple.MCX.timemachine', fileName: 'com.apple.MCX.TimeMachine', title: 'Time Machine' },
  
  // Note: The cache now stores policies by payloadType (from YAML), not filename.
  // These mappings are primarily used as fallback for direct GitHub API fetches
  // when a policy is not found in cache. Most cases work automatically now.
]

export function getFileNameForPayloadType(payloadType: string): string {
  const mapping = POLICY_MAPPINGS.find(m => m.payloadType === payloadType)
  return mapping ? mapping.fileName : payloadType
}

export function getTitleForPayloadType(payloadType: string): string | undefined {
  const mapping = POLICY_MAPPINGS.find(m => m.payloadType === payloadType)
  return mapping?.title
}

export function getAlternativeFileNames(payloadType: string): string[] {
  const alternatives = [payloadType]
  
  // Add mapped filename if exists
  const mappedFileName = getFileNameForPayloadType(payloadType)
  if (mappedFileName !== payloadType) {
    alternatives.push(mappedFileName)
  }
  
  // Handle MCX patterns
  if (payloadType.includes('MCX')) {
    const mcxVariations = [
      payloadType.replace('com.apple.MCX', 'com.apple.MCX(Accounts)'),
      payloadType.replace('com.apple.MCX', 'com.apple.MCX(EnergySaver)'),
      payloadType.replace('com.apple.MCX', 'com.apple.MCX(Mobility)'),
      payloadType.replace('com.apple.MCX', 'com.apple.MCX(TimeServer)'),
      payloadType.replace('com.apple.MCX', 'com.apple.MCX(WiFi)'),
      payloadType.replace('com.apple.MCX', 'com.apple.MCX.FileVault2'),
      payloadType.replace('com.apple.MCX', 'com.apple.MCX.TimeMachine'),
    ]
    alternatives.push(...mcxVariations)
  }
  
  // Handle application access
  if (payloadType.includes('applicationaccess')) {
    alternatives.push(
      payloadType.replace('applicationaccess.new', 'applicationaccess'),
      payloadType.replace('.new', '')
    )
  }
  
  return [...new Set(alternatives)] // Remove duplicates
}
