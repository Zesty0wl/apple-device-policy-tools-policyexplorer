import type { Metadata } from 'next'
import { Download } from 'lucide-react'
import Footer from '@/components/Footer'
import { pageMetadata } from '@/lib/pageMetadata'
import { openBranch } from '@/lib/policyData'
import { BASE_PATH, siteUrl } from '@/lib/site'
import CopyBlock from './CopyBlock'

export const dynamic = 'force-dynamic'

// Agent definitions served by app/agents/[file].
const CLAUDE_AGENT = 'apple-device-policy.md'
const COPILOT_AGENT = 'apple-device-policy.agent.md'

export const generateMetadata = (): Metadata => pageMetadata({
  title: 'Use Apple policy data with AI | Apple Device Policy Explorer',
  description: 'Give your AI assistant Apple’s own MDM and DDM definitions, so it uses real payload types, keys and version support when it writes or checks a profile.',
  path: '/for-agents',
})

const prompt = () => `Fetch ${siteUrl()}/llms.txt and follow it. It documents a read-only API over Apple's MDM and Declarative Device Management (DDM) policy definitions. Use GET /api/search to find relevant payloads, then GET /api/policy/{payloadType} for the full key list and per-OS version support. Only use payloads and keys that appear in that data, and don't guess. Then help me with:

<describe your task here>`

const EXAMPLES = [
  {
    title: 'Find the right key',
    text: 'I want to stop macOS devices joining Wi-Fi networks that weren’t installed by a profile. Which payload and key controls that, and from which OS version?',
  },
  {
    title: 'See what’s new',
    text: 'What new Declarative Device Management settings shipped in the latest OS release? Draft a starter declaration for one of them.',
  },
  {
    title: 'Design a profile',
    text: 'Build a passcode policy profile for supervised iPads, using the real keys and their default values.',
  },
  {
    title: 'Check availability',
    text: 'Is the "block screenshots" restriction available on visionOS, and if so since which version?',
  },
]

const install = (folder: string, file: string) => `mkdir -p ${folder}\ncurl -o ${folder}/${file} \\\n  ${siteUrl()}/agents/${file}`

const agents = () => [
  {
    tool: 'Claude Code', file: CLAUDE_AGENT, command: install('.claude/agents', CLAUDE_AGENT),
    use: <>Describe your task and it’s chosen automatically. To use it in every project, put it in <code>~/.claude/agents/</code>.</>,
  },
  {
    tool: 'GitHub Copilot CLI', file: COPILOT_AGENT, command: install('~/.copilot/agents', COPILOT_AGENT),
    use: <>Run <code>copilot --agent apple-device-policy</code>, or type <code>/agent</code> to pick it. To share it with a team, put it in a repository’s <code>.github/agents/</code>.</>,
  },
  {
    tool: 'Copilot in VS Code', file: COPILOT_AGENT, command: install('.github/agents', COPILOT_AGENT),
    use: <>Reload the window, open Copilot Chat and pick <strong>Apple Device Policy</strong>. This needs a version with custom agents.</>,
  },
]

const card = 'mt-5 rounded-lg border border-slate-300 bg-white p-4 shadow-sm sm:p-5 [&_code]:font-mono [&_code]:text-[0.9em]'
const heading = 'text-lg font-semibold text-slate-900'
const text = 'mt-1 max-w-prose text-sm leading-6 text-slate-600'
const link = 'text-indigo-700 underline underline-offset-2 hover:text-indigo-900'

export default async function ForAgentsPage() {
  const total = (await (await openBranch()).status()).policyCount

  return (
    <>
      <main className="min-h-screen bg-slate-100">
        <div className="mx-auto max-w-4xl px-4 py-6">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Use this data with your AI assistant</h1>
          <p className={text}>
            AI models often invent payload types and keys. Point yours at this site and it can look up {total ? `all ${total} of Apple’s policies` : 'Apple’s policies'}, with their settings and the OS versions that support them. It’s free and needs no account.
          </p>

          <section className={card}>
            <h2 className={heading}>Any assistant that can open web pages</h2>
            <p className={text}>Paste this, then replace the last line with your task.</p>
            <div className="mt-4"><CopyBlock label="Prompt" text={prompt()} /></div>
            <p className={text}>If it already knows what you’re doing, the address alone is often enough:</p>
            <div className="mt-3"><CopyBlock label="Address" text={`${siteUrl()}/llms.txt`} /></div>
          </section>

          <section className={card}>
            <h2 className={heading}>Coding assistants</h2>
            <p className={text}>Install a ready-made agent that knows how to search this data and how to write and check profiles. It’s one text file.</p>
            <ul className="mt-4 divide-y divide-slate-200 border-t border-slate-200">
              {agents().map(a => (
                <li key={a.tool} className="grid gap-3 py-4 last:pb-0 md:grid-cols-[15rem_minmax(0,1fr)] md:gap-6">
                  <div className="text-sm leading-6 text-slate-600">
                    <h3 className="font-medium text-slate-900">{a.tool}</h3>
                    <p>{a.use}</p>
                    <a href={`${BASE_PATH}/agents/${a.file}`} download className={`qwa-event-name=Agent+File+Download qwa-event-tool=${a.tool.replace(/\s+/g, '+')} qwa-event-file=${a.file} mt-1 inline-flex min-h-8 items-center gap-1.5 font-medium ${link}`}>
                      <Download className="h-4 w-4" aria-hidden="true" />Download the file
                    </a>
                  </div>
                  <CopyBlock label={`Install for ${a.tool}`} text={a.command} />
                </li>
              ))}
            </ul>
          </section>

          <section className={card}>
            <h2 className={heading}>Things to ask</h2>
            <dl className="mt-3 grid gap-x-6 gap-y-4 sm:grid-cols-2">
              {EXAMPLES.map(ex => (
                <div key={ex.title} className="text-sm leading-6">
                  <dt className="font-medium text-slate-900">{ex.title}</dt>
                  <dd className="text-slate-600">{ex.text}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className={card}>
            <h2 className={heading}>Build your own tool</h2>
            <p className={text}>
              The read-only API is described by an <a className={link} href={`${BASE_PATH}/openapi.json`}>OpenAPI 3.1 file</a>. There’s also <a className={link} href={`${BASE_PATH}/llms-full.txt`}>a list of every policy</a> in one text file.
            </p>
            <div className="mt-4 space-y-3">
              <CopyBlock label="Search" text={`curl "${siteUrl()}/api/search?q=wifi&os=macOS&category=mdm&limit=5"`} />
              <CopyBlock label="Get one policy with all its settings" text={`curl "${siteUrl()}/api/policy/com.apple.mobiledevice.passwordpolicy"`} />
            </div>
            <p className={text}>Search accepts <code>q</code>, <code>os</code>, <code>category</code> (mdm or ddm), <code>status</code> (new or deprecated), <code>branch</code>, <code>limit</code> and <code>offset</code>.</p>
          </section>
        </div>
        <div className="h-8" />
      </main>
      <Footer />
    </>
  )
}
