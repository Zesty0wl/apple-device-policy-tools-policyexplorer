import type { Metadata } from 'next'
import Link from 'next/link'
import { Bot, Link2, MessageSquare, Search, FileJson, ListTree, Wrench, ArrowRight, ExternalLink, CheckCircle2, Download, Terminal, Code } from 'lucide-react'
import { openBranch } from '@/lib/policyData'
import { BASE_PATH, siteUrl } from '@/lib/site'
import CopyBlock from './CopyBlock'

export const dynamic = 'force-dynamic'

// Pre-built agent definitions served by app/agents/[file].
const CLAUDE_AGENT_PATH = '/agents/apple-device-policy.md'
const COPILOT_AGENT_PATH = '/agents/apple-device-policy.agent.md'

export const generateMetadata = (): Metadata => ({
  title: 'Use with AI — Apple policy data for your AI assistant',
  description:
    'Point your AI assistant at the Apple Device Policy Explorer to design and troubleshoot Apple MDM and Declarative Device Management policies with accurate, up-to-date payload types, keys, and per-OS version support.',
  alternates: { canonical: `${siteUrl()}/for-agents` },
  openGraph: {
    title: 'Use Apple Device Policy data with your AI assistant',
    description:
      'Give your AI model one URL and it can search and read Apple MDM/DDM policy definitions to generate accurate profiles.',
    url: `${siteUrl()}/for-agents`,
    type: 'website',
  },
})

const prompt = () => `Fetch ${siteUrl()}/llms.txt and follow it. It documents a read-only API over Apple's MDM and Declarative Device Management (DDM) policy definitions. Use GET /api/search to find relevant payloads, then GET /api/policy/{payloadType} for the full key list and per-OS version support. Only use payloads and keys that appear in that data — do not guess. Then help me with:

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

function AgentCard({
  icon: Icon,
  tool,
  file,
  fileUrl,
  install,
  use,
}: {
  icon: any
  tool: string
  file: string
  fileUrl: string
  install: string
  use: React.ReactNode
}) {
  return (
    <div className="flex min-w-0 flex-col rounded-lg border border-slate-200 bg-slate-50 p-4 break-words">
      <div className="flex items-center gap-2 mb-1">
        <Icon className="w-5 h-5 text-indigo-600" />
        <h3 className="font-semibold text-slate-900">{tool}</h3>
      </div>
      <a
        href={`${BASE_PATH}${fileUrl}`}
        download
        className={`qwa-event-name=Agent+File+Download qwa-event-tool=${tool.replace(/\s+/g, '+')} qwa-event-file=${file} inline-flex items-center gap-1.5 text-sm text-indigo-700 hover:text-indigo-900 mb-3 w-fit`}
      >
        <Download className="w-4 h-4" />
        <code className="text-xs">{file}</code>
      </a>
      <CopyBlock label="Download into place" text={install} />
      <div className="text-xs text-slate-600 mt-3 leading-relaxed">{use}</div>
    </div>
  )
}

function Step({ n, icon: Icon, title, children }: { n: number; icon: any; title: string; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-6">
      <div className="flex items-center gap-3 mb-4">
        <div className="flex items-center justify-center w-9 h-9 rounded-lg bg-indigo-50 text-indigo-700 font-semibold">
          {n}
        </div>
        <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
          <Icon className="w-5 h-5 text-slate-400" />
          {title}
        </h2>
      </div>
      {children}
    </div>
  )
}

export default async function ForAgentsPage() {
  const total = (await (await openBranch()).status()).policyCount

  const datasetLabel = total > 0
    ? `${total} Apple MDM & DDM payloads`
    : 'Apple’s full set of MDM & DDM payloads'

  return (
    <main className="min-h-screen bg-slate-100">
      <div className="container mx-auto px-4 max-w-4xl py-10 md:py-14">

        {/* Hero */}
        <div className="mb-10">
          <div className="inline-flex items-center gap-2 rounded-full bg-indigo-50 text-indigo-700 text-sm font-medium px-3 py-1 mb-4">
            <Bot className="w-4 h-4" />
            For AI assistants
          </div>
          <h1 className="text-3xl md:text-4xl font-bold text-slate-900 tracking-tight">
            Use this data with your AI assistant
          </h1>
          <p className="mt-4 text-lg text-slate-600 leading-relaxed">
            Designing or troubleshooting an Apple device policy with an AI model? Point it at this
            site and it can look up the real <strong>payload types, keys, and per-OS version
            support</strong> instead of guessing — so the profiles it generates actually work.
          </p>
          <p className="mt-3 text-sm text-slate-500">
            {datasetLabel}, mirrored hourly from Apple&rsquo;s official{' '}
            <code className="text-slate-700">device-management</code> repository · iOS · macOS · tvOS · watchOS · visionOS
          </p>
        </div>

        <div className="space-y-6">

          {/* Featured: ready-made agents */}
          <div className="bg-white rounded-xl border border-indigo-200 p-6">
            <div className="flex items-center gap-2 mb-1">
              <span className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-indigo-600 text-white">
                <Bot className="w-5 h-5" />
              </span>
              <h2 className="text-lg font-semibold text-slate-900">Install a ready-made agent</h2>
            </div>
            <p className="text-slate-600 mb-5">
              Want the best results with no prompt engineering? We publish a pre-built agent that
              already knows the API, the data model, and how to author and validate profiles.
              Download it for your tool:
            </p>
            <div className="grid md:grid-cols-3 gap-3">
              <AgentCard
                icon={Terminal}
                tool="Claude Code"
                file="apple-device-policy.md"
                fileUrl={CLAUDE_AGENT_PATH}
                install={`mkdir -p .claude/agents\ncurl -o .claude/agents/apple-device-policy.md \\\n  ${siteUrl()}${CLAUDE_AGENT_PATH}`}
                use={<>Then just describe your task — Claude Code auto-selects it from its description. Manage with <code>/agents</code>. Use <code>~/.claude/agents/</code> to enable it in every project.</>}
              />
              <AgentCard
                icon={Terminal}
                tool="GitHub Copilot CLI"
                file="apple-device-policy.agent.md"
                fileUrl={COPILOT_AGENT_PATH}
                install={`mkdir -p ~/.copilot/agents\ncurl -o ~/.copilot/agents/apple-device-policy.agent.md \\\n  ${siteUrl()}${COPILOT_AGENT_PATH}`}
                use={<>Run <code>copilot --agent apple-device-policy --prompt &quot;…&quot;</code>, or type <code>/agent</code> in interactive mode to pick it. Drop it in a repo&rsquo;s <code>.github/agents/</code> to share with your team.</>}
              />
              <AgentCard
                icon={Code}
                tool="Copilot in VS Code"
                file="apple-device-policy.agent.md"
                fileUrl={COPILOT_AGENT_PATH}
                install={`mkdir -p .github/agents\ncurl -o .github/agents/apple-device-policy.agent.md \\\n  ${siteUrl()}${COPILOT_AGENT_PATH}`}
                use={<>Reload the window, open Copilot Chat, and pick <strong>Apple Device Policy</strong> from the agent picker (or <code>@</code>-mention it). Needs a recent VS Code + Copilot with custom-agent support.</>}
              />
            </div>
            <p className="text-xs text-slate-500 mt-4">
              Same agent, two formats: <code>.md</code> for Claude Code, <code>.agent.md</code> for
              GitHub Copilot. Both just call the public API below — nothing to install server-side.
            </p>
          </div>

          {/* Divider into the no-tooling path */}
          <div className="flex items-center gap-3 pt-2">
            <div className="h-px flex-1 bg-slate-200" />
            <span className="text-sm font-medium text-slate-500">or use it with any assistant</span>
            <div className="h-px flex-1 bg-slate-200" />
          </div>

          {/* Step 1 — the URL */}
          <Step n={1} icon={Link2} title="Give your assistant this link">
            <p className="text-slate-600 mb-4">
              This single file tells the model what data exists and how to query it. Most models
              with web access will take it from here.
            </p>
            <CopyBlock inline label="Paste this URL" text={`${siteUrl()}/llms.txt`} />
            <div className="mt-4 flex items-start gap-2 rounded-lg bg-amber-50 border border-amber-200 p-3 text-sm text-amber-900">
              <CheckCircle2 className="w-4 h-4 mt-0.5 flex-shrink-0" />
              <span>
                Your model needs the ability to browse / fetch URLs (e.g. Claude with web,
                ChatGPT with browsing, Cursor, GitHub Copilot). A fully offline chat can&rsquo;t reach it.
              </span>
            </div>
          </Step>

          {/* Step 2 — the prompt */}
          <Step n={2} icon={MessageSquare} title="Or paste this prompt to be explicit">
            <p className="text-slate-600 mb-4">
              Copy this, replace the last line with what you&rsquo;re trying to do, and send it.
            </p>
            <CopyBlock label="Prompt" text={prompt()} />
          </Step>

          {/* Step 3 — examples */}
          <Step n={3} icon={Search} title="Try it with a real task">
            <p className="text-slate-600 mb-4">
              Swap any of these in for the last line of the prompt:
            </p>
            <div className="grid sm:grid-cols-2 gap-3">
              {EXAMPLES.map((ex) => (
                <div key={ex.title} className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <div className="text-sm font-semibold text-slate-900 mb-1">{ex.title}</div>
                  <p className="text-sm text-slate-600 leading-relaxed">&ldquo;{ex.text}&rdquo;</p>
                </div>
              ))}
            </div>
          </Step>

          {/* How it works */}
          <div className="bg-white rounded-xl border border-slate-200 p-6">
            <h2 className="text-lg font-semibold text-slate-900 mb-4">How it works</h2>
            <ol className="space-y-3 text-slate-600">
              <li className="flex gap-3">
                <span className="text-indigo-600 font-semibold">1.</span>
                <span>
                  The model reads <code className="text-slate-700">/llms.txt</code> to learn the dataset,
                  how fresh it is, and the available endpoints.
                </span>
              </li>
              <li className="flex gap-3">
                <span className="text-indigo-600 font-semibold">2.</span>
                <span>
                  It <strong>searches</strong> with <code className="text-slate-700">/api/search</code> to
                  find relevant payloads (filter by platform, category, or what&rsquo;s new/deprecated).
                </span>
              </li>
              <li className="flex gap-3">
                <span className="text-indigo-600 font-semibold">3.</span>
                <span>
                  It <strong>drills down</strong> with <code className="text-slate-700">/api/policy/&#123;payloadType&#125;</code> to
                  get every key, its type, default, and exactly which OS versions support it.
                </span>
              </li>
            </ol>
          </div>

          {/* Developer / tool-using section */}
          <div className="bg-white rounded-xl border border-slate-200 p-6">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900 mb-2">
              <Wrench className="w-5 h-5 text-slate-400" />
              Building a tool or custom agent?
            </h2>
            <p className="text-slate-600 mb-5">
              The API is documented for programmatic use. Load the OpenAPI spec into your agent
              framework and it gets <code className="text-slate-700">searchPolicies</code> and{' '}
              <code className="text-slate-700">getPolicy</code> tools directly.
            </p>
            <div className="grid sm:grid-cols-2 gap-3">
              <a href={`${siteUrl()}/openapi.json`} className="group flex items-start gap-3 rounded-lg border border-slate-200 p-4 hover:border-indigo-300 hover:bg-indigo-50/40 transition-colors">
                <FileJson className="w-5 h-5 text-indigo-600 mt-0.5" />
                <div>
                  <div className="text-sm font-semibold text-slate-900 flex items-center gap-1">
                    OpenAPI 3.1 spec <ExternalLink className="w-3 h-3 text-slate-400" />
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">/openapi.json · also at /.well-known/openapi.json</div>
                </div>
              </a>
              <a href={`${siteUrl()}/llms-full.txt`} className="group flex items-start gap-3 rounded-lg border border-slate-200 p-4 hover:border-indigo-300 hover:bg-indigo-50/40 transition-colors">
                <ListTree className="w-5 h-5 text-indigo-600 mt-0.5" />
                <div>
                  <div className="text-sm font-semibold text-slate-900 flex items-center gap-1">
                    Full policy index <ExternalLink className="w-3 h-3 text-slate-400" />
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">/llms-full.txt · every payload in one fetch</div>
                </div>
              </a>
            </div>
            <div className="mt-5 space-y-3">
              <CopyBlock label="Search (compact, filtered)" inline text={`curl "${siteUrl()}/api/search?q=wifi&os=macOS&category=mdm&limit=5"`} />
              <CopyBlock label="Full detail for one payload" inline text={`curl "${siteUrl()}/api/policy/com.apple.mobiledevice.passwordpolicy?branch=release"`} />
            </div>
            <p className="mt-4 text-xs text-slate-500">
              Search parameters: <code className="text-slate-600">q</code>, <code className="text-slate-600">os</code> (iOS/macOS/tvOS/watchOS/visionOS),{' '}
              <code className="text-slate-600">category</code> (mdm/ddm), <code className="text-slate-600">status</code> (new/deprecated),{' '}
              <code className="text-slate-600">branch</code>, <code className="text-slate-600">limit</code>, <code className="text-slate-600">offset</code>.
            </p>
          </div>

          {/* CTA */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 rounded-xl bg-slate-900 text-white p-6">
            <div>
              <div className="font-semibold">Prefer to browse it yourself?</div>
              <div className="text-slate-300 text-sm">Explore the same data in the human UI.</div>
            </div>
            <Link href="/" className="inline-flex items-center gap-2 rounded-lg bg-white text-slate-900 font-medium px-4 py-2 hover:bg-slate-100 transition-colors">
              Open Policy Explorer <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

        </div>
      </div>
    </main>
  )
}
