# Apple Device Policy Explorer

Browse and search every MDM configuration profile payload and Declarative Device Management (DDM) declaration that Apple
publishes, for iOS, macOS, tvOS, watchOS and visionOS. See what each setting needs, which OS version added or deprecated
it, what's new in the latest release, and a sample for most policies.

The data comes from Apple's public [device-management](https://github.com/apple/device-management) repository and is
checked for changes every hour. The same data is available as a JSON API, with an OpenAPI description and ready-made agent
files for AI assistants.

It runs entirely on Cloudflare Workers, with no server to look after.

## What's in it

| Address (under `/policy-explorer`) | What it is |
|---|---|
| `/` | Searchable list of policies |
| `/detail?type=…` | One policy: requirements, settings, a sample and related policies |
| `/report` | What was added, deprecated or removed in an OS version |
| `/for-agents` | How to use the data with an AI assistant |
| `/llms.txt`, `/llms-full.txt` | Plain-text overview and index for AI assistants |
| `/openapi.json` | OpenAPI 3.1 description of the API |
| `/api/search` | Filtered, paged search |
| `/api/search-index` | Text of every setting, for searching in the browser |
| `/api/policy/{payloadType}` | The full record for one policy |
| `/api/policies`, `/api/policy-graph` | Everything at once |
| `/api/cache-status` | Counts, and when the data was last checked |

Data endpoints accept `?branch=` for Apple's pre-release (`seed_…`) branches. The default is `release`.

## How it works

```
Every hour:  GitHub ──► worker.ts (scheduled) ──► R2
On request:  browser ──► worker.ts (fetch) ──► Next.js ──► R2
```

1. The refresh lists the branches in Apple's repository, using the same address `git` does. It needs no GitHub token.
2. For each branch with a new commit, it streams that commit's archive, parses the YAML definitions and writes a new
   version of the data to R2.
3. It writes the manifest last, so readers always see a complete update. If anything looks wrong (GitHub is down, or most
   of the policies have disappeared), the previous data stays in use and the next run tries again.

| Folder | Contents |
|---|---|
| `worker.ts` | Entry point: page cache, hourly refresh and the manual refresh endpoint |
| `src/data/` | Downloading, parsing and storing Apple's definitions. No Next.js code |
| `src/lib/` | Reading the stored data, search, and shared helpers |
| `src/app/` | Pages and API routes |
| `src/agents/` | Source of the downloadable agent files |
| `test/` | Tests for the data, search and report code |

Built with Next.js, React, Tailwind CSS and the [OpenNext](https://opennext.js.org/cloudflare) adapter.

## Run your own

You need Node.js 22 or later and a Cloudflare account with R2 turned on. The Worker is about 1.1 MB compressed and uses
more CPU time per page than the free Workers plan allows, so use the paid plan.

1. Install the dependencies and sign in:
   ```bash
   npm ci
   npx wrangler login
   ```
2. Copy the example settings, then change `name`, `bucket_name` and `SITE_URL` to your own. Git ignores the copy.
   ```bash
   cp wrangler.example.jsonc wrangler.jsonc
   ```
3. Create the bucket, using the name you chose:
   ```bash
   npx wrangler r2 bucket create my-policy-explorer
   ```
4. Put a long random value in `.dev.vars`. This file is ignored by git.
   ```bash
   echo "ADMIN_TOKEN=$(openssl rand -hex 32)" > .dev.vars
   ```
5. Deploy:
   ```bash
   npm run deploy -- --secrets-file .dev.vars
   ```
6. Load the data now instead of waiting for the next hour:
   ```bash
   curl -X POST -H "Authorization: Bearer YOUR_ADMIN_TOKEN" https://YOUR_ADDRESS/policy-explorer/admin/refresh
   ```
   Add `?force=1` to rebuild data that hasn't changed, for example after editing the parser.

### Settings

These are in `wrangler.jsonc`, under `vars`.

| Setting | Purpose |
|---|---|
| `SITE_URL` | Public address including `/policy-explorer`, used in links, metadata and API documentation |
| `NOINDEX` | `"true"` asks search engines not to list the site |
| `QWA_SITE`, `QWA_SCRIPT_URL` | Site name and script address for Quick Web Analytics. Leave empty for no analytics. Each policy is recorded as its own page, `/detail/<policy>` |

## Develop

```bash
npm run preview     # build, then run in the Workers runtime with local storage
npm test            # unit tests
npm run typecheck
```

Local storage starts empty. Load it with the refresh command above, using the address that `preview` prints.

`npm run dev` starts the Next.js development server. It shares the local storage that `preview` filled, but the refresh
endpoint is only in `preview`.

## Licence

[MIT](LICENSE). Apple's definitions belong to Apple and are covered by the licence in
[their repository](https://github.com/apple/device-management).

This is an independent project. It isn't affiliated with or supported by Apple Inc. Check configurations against Apple's
documentation before you deploy them to managed devices.
