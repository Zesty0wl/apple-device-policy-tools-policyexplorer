/**
 * Compares semantic versions like "18.1", "26.0", "10.7.1"
 * @returns -1 if v1 < v2, 0 if equal, 1 if v1 > v2
 */
export function compareVersions(v1: string, v2: string): number {
  if (!v1 || v1 === 'n/a') return -1
  if (!v2 || v2 === 'n/a') return 1
  
  const parts1 = v1.split('.').map(p => parseInt(p, 10) || 0)
  const parts2 = v2.split('.').map(p => parseInt(p, 10) || 0)
  
  const maxLength = Math.max(parts1.length, parts2.length)
  
  for (let i = 0; i < maxLength; i++) {
    const p1 = parts1[i] || 0
    const p2 = parts2[i] || 0
    if (p1 < p2) return -1
    if (p1 > p2) return 1
  }
  
  return 0
}

const major = (version: string) => version.split('.')[0]

/** Where something arrived in the newest yearly release or an update to it, as "iOS 27.0, macOS 27.2". Empty if nowhere. */
export function newIn(supportedOS: { [os: string]: any } | undefined, latestVersions: { [os: string]: string } | undefined): string {
  return Object.entries(supportedOS ?? {})
    .filter(([os, d]) => d?.introduced && d.introduced !== 'n/a' && latestVersions?.[os] && major(String(d.introduced)) === major(latestVersions[os]))
    .map(([os, d]) => `${os} ${d.introduced}`)
    .join(', ')
}
