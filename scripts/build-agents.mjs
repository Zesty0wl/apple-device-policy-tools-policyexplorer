// Bundles src/agents/*.md into a module, because a Worker has no files to read at run time.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'

const from = new URL('../src/agents/', import.meta.url)
const to = new URL('../src/generated/', import.meta.url)
const files = Object.fromEntries(readdirSync(from).filter(f => f.endsWith('.md')).sort().map(f => [f, readFileSync(new URL(f, from), 'utf8')]))
mkdirSync(to, { recursive: true })
writeFileSync(new URL('agents.ts', to), `// Made by scripts/build-agents.mjs. Don't edit.\nexport const AGENT_FILES: Record<string, string> = ${JSON.stringify(files, null, 2)}\n`)
