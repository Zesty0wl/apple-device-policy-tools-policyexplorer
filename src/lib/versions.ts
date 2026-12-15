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
