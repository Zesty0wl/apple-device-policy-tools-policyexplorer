import { describe, expect, it } from 'vitest'
import type { PolicySummary } from '../src/lib/policyTypes'
import { buildReport, changeSummary, reportCsv, reportMarkdown, versionChoices } from '../src/lib/report'

const policy = (title: string, rest: Partial<PolicySummary>): PolicySummary => ({
  title, payloadType: title, description: `About ${title}.`, supportedOS: ['iOS'], keyCount: 0, keys: [], category: 'Configuration Profile', ...rest,
})
const key = (name: string, introduced?: string, rest = {}) => ({ key: name, title: name, content: '', introduced: introduced ? { iOS: introduced } : undefined, ...rest })
const policies = [
  policy('B', { keys: [key('box', '27.0', { content: '=1|2' }), key('box.inside', '27.0'), key('late', '27.3'), key('old', '26.0', { deprecated: { iOS: '27.3' }, removed: { iOS: '28.0' } })] }),
  policy('Z', { payloadIntroduced: { iOS: '27.3' }, keys: [key('any', '27.3')] }),
  policy('Mac', { payloadIntroduced: { macOS: '27.0' } }),
]

describe('the changes report', () => {
  it('covers a whole major version, newest first', () => {
    const r = buildReport(policies, 'iOS', '27')
    expect(r.versions).toEqual(['28.0', '27.3', '27.0', '26.0'])
    expect(r.changes.new.map(p => [p.title, p.version, p.keys.map(k => k.key)])).toEqual([['Z', '27.3', []], ['B', undefined, ['box', 'late']]])
    expect(r.changes.deprecated[0]!.keys.map(k => k.key)).toEqual(['old'])
    expect(changeSummary(r.changes.new)).toBe('1 policy and 2 settings')
    expect(versionChoices(r.versions)[1]).toEqual({ major: '27', updates: ['27.3', '27.0'] })
  })
  it('covers one update, and falls back to the newest major version', () => {
    expect(buildReport(policies, 'iOS', '27.0').changes.new.map(p => p.title)).toEqual(['B'])
    expect(buildReport(policies, 'iOS', '99').version).toBe('28')
    expect(buildReport(policies, 'nonsense')).toMatchObject({ os: 'iOS', version: '28' })
    expect(buildReport([], 'macOS')).toMatchObject({ os: 'macOS', version: '', versions: [] })
  })
  it('exports safely', () => {
    const r = buildReport(policies, 'iOS', '27')
    const link = (t: string, k?: string) => `https://x/${t}${k ? `#${k}` : ''}`
    expect(reportMarkdown(r, ['new'], 'release', 'today', link)).toContain('=1\\|2')
    const csv = reportCsv(r, ['new', 'deprecated'], link)
    expect(csv).toContain("'=1|2")
    expect(csv.trim().split('\r\n')).toHaveLength(5)
  })
})
