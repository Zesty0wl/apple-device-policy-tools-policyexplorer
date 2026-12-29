import { isExampleFile, isPolicyFile, type SourceFile } from './parse'
import { readTar } from './tar'

const REPO = 'apple/device-management'
const headers = { 'User-Agent': 'apple-device-policy-explorer' }

export interface Branch { name: string; sha: string }

/** Parses git's list of references (the "smart HTTP" format), keeping only branches, with `release` first. */
export function parseRefs(body: string): Branch[] {
  const branches: Branch[] = []
  let at = 0
  let complete = false
  while (at + 4 <= body.length) {
    const length = parseInt(body.slice(at, at + 4), 16)
    if (Number.isNaN(length)) throw new Error("GitHub's list of branches couldn't be read")
    if (length < 4) {
      // 0000 separates sections, and the last one ends the list.
      complete = at + 4 === body.length
      at += 4
      continue
    }
    const line = body.slice(at + 4, at + length).replace(/\0.*$/s, '').trimEnd()
    const match = line.match(/^([0-9a-f]{40}) refs\/heads\/(.+)$/)
    if (match) branches.push({ sha: match[1]!, name: match[2]! })
    at += length
  }
  if (!complete) throw new Error("GitHub's list of branches was cut short")
  return branches.sort((a, b) =>
    a.name === 'release' ? -1 : b.name === 'release' ? 1 : a.name.localeCompare(b.name))
}

// These are the addresses git itself uses, so they need no token and don't count against the GitHub API's limits.
export async function listBranches(): Promise<Branch[]> {
  const res = await fetch(`https://github.com/${REPO}.git/info/refs?service=git-upload-pack`, { headers, signal: AbortSignal.timeout(30_000) })
  if (!res.ok) throw new Error(`GitHub answered HTTP ${res.status} for the list of branches`)
  // latin1, so string positions are byte positions, which is what the format counts in.
  return parseRefs(new TextDecoder('latin1').decode(await res.arrayBuffer()))
}

/** Downloads one commit and returns the policy definitions and examples in it. */
export async function downloadCommit(sha: string): Promise<{ files: SourceFile[]; commitDate: string | null }> {
  const res = await fetch(`https://codeload.github.com/${REPO}/tar.gz/${sha}`, { headers, signal: AbortSignal.timeout(120_000) })
  if (!res.ok || !res.body) throw new Error(`GitHub answered HTTP ${res.status} for commit ${sha.slice(0, 8)}`)
  const files: SourceFile[] = []
  let commitDate: string | null = null
  for await (const entry of readTar(res.body.pipeThrough(new DecompressionStream('gzip') as ReadableWritablePair<Uint8Array, Uint8Array>))) {
    const path = entry.path.slice(entry.path.indexOf('/') + 1) // drop the top folder
    if (!isPolicyFile(path) && !isExampleFile(path)) continue
    files.push({ path, text: await entry.text() })
    commitDate ??= new Date(entry.mtime * 1000).toISOString()
  }
  return { files, commitDate }
}
