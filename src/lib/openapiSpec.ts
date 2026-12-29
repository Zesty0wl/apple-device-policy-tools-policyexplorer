import { siteUrl } from './site'

// Version of the API CONTRACT (the endpoint shapes below), independent of the
// cache's storage-schema version. Bump when the request/response shape changes.
const API_VERSION = '1.1.0'

// Hand-authored OpenAPI 3.1 spec for the agent-facing endpoints. Built per
// request so the live data version / last-updated stamp stay accurate, while
// the contract version is fixed.
export function buildOpenApiSpec({ dataVersion, lastUpdated }: { dataVersion: string; lastUpdated?: string }) {
  const base = siteUrl()

  const description = [
    "Read-only API over an hourly-refreshed mirror of Apple's device-management",
    'repository: MDM Configuration Profile payloads and Declarative Device',
    'Management (DDM) declarations, with per-OS version availability.',
    '',
    'Intended for AI agents and tools: call /api/search for a compact, filtered',
    'list, then GET /api/policy/{payloadType} for the authoritative full record.',
    'See /llms.txt for an agent-oriented overview and worked examples.',
    '',
    `Data cache schema version: ${dataVersion}.`,
    lastUpdated ? `Data last updated: ${lastUpdated}.` : '',
  ].filter(Boolean).join('\n')

  return {
    openapi: '3.1.0',
    info: {
      title: 'Apple Device Policy Explorer API',
      version: API_VERSION,
      description,
      contact: { url: `${base}/llms.txt` },
    },
    servers: [{ url: base }],
    paths: {
      '/api/search': {
        get: {
          operationId: 'searchPolicies',
          summary: 'Search Apple MDM/DDM policies (compact, filtered, paginated)',
          description:
            'Returns small result rows plus a detailUrl. Drill into a payloadType with GET /api/policy/{payloadType} for full keys.',
          parameters: [
            { name: 'q', in: 'query', required: false, description: 'Free text. Every word must match the policy (title, identifier, description) or one of its keys. Case and hyphens are ignored; best match first.', schema: { type: 'string' } },
            { name: 'os', in: 'query', required: false, description: 'Filter to a platform.', schema: { type: 'string', enum: ['iOS', 'macOS', 'tvOS', 'watchOS', 'visionOS'] } },
            { name: 'category', in: 'query', required: false, description: 'mdm = Configuration Profile; ddm = Declarative declarations.', schema: { type: 'string', enum: ['mdm', 'ddm'] } },
            { name: 'status', in: 'query', required: false, description: 'Filter to newly introduced or deprecated policies.', schema: { type: 'string', enum: ['new', 'deprecated'] } },
            { name: 'branch', in: 'query', required: false, description: "Source branch; defaults to 'release'.", schema: { type: 'string', default: 'release' } },
            { name: 'limit', in: 'query', required: false, schema: { type: 'integer', default: 25, minimum: 1, maximum: 100 } },
            { name: 'offset', in: 'query', required: false, schema: { type: 'integer', default: 0, minimum: 0 } },
          ],
          responses: {
            '200': {
              description: 'Matching policies.',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/SearchResponse' } } },
            },
            '500': {
              description: 'Server error.',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
            },
          },
        },
      },
      '/api/policy/{payloadType}': {
        get: {
          operationId: 'getPolicy',
          summary: 'Full definition for one payload',
          description:
            'The authoritative record: every key with type, default, description, and per-OS introduced/deprecated versions. Use this when generating a policy.',
          parameters: [
            { name: 'payloadType', in: 'path', required: true, description: "e.g. 'com.apple.mobiledevice.passwordpolicy' or a declaration: 'com.apple.configuration.passcode.settings' or 'passcode.settings'.", schema: { type: 'string' } },
            { name: 'branch', in: 'query', required: false, schema: { type: 'string', default: 'release' } },
          ],
          responses: {
            '200': {
              description: 'The full policy definition.',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/PolicyDetail' } } },
            },
            '404': {
              description: 'No such payloadType on this branch.',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
            },
          },
        },
      },
      '/api/policies': {
        get: {
          operationId: 'listPolicies',
          summary: 'All policies for a branch (heavy — includes all keys)',
          description: 'Prefer /api/search for normal use; this returns the entire dataset with full keys.',
          parameters: [
            { name: 'branch', in: 'query', required: false, schema: { type: 'string', default: 'release' } },
          ],
          responses: {
            '200': {
              description: 'Full policy list.',
              content: { 'application/json': { schema: { type: 'object', additionalProperties: true } } },
            },
          },
        },
      },
    },
    components: {
      schemas: {
        SearchResponse: {
          type: 'object',
          properties: {
            query: {
              type: 'object',
              properties: {
                q: { type: ['string', 'null'] },
                corrected: { type: 'string', description: 'Present only if q matched nothing and this was searched for instead.' },
                os: { type: ['string', 'null'] },
                note: { type: 'string', description: 'Present only if nothing matched because no policy sets what q asks for.' },
                unknownOS: { type: 'string', description: 'Present only if os was not a known platform, so was ignored.' },
                category: { type: ['string', 'null'] },
                status: { type: 'string' },
              },
            },
            branch: { type: 'string' },
            availableBranches: { type: 'array', items: { type: 'string' } },
            total: { type: 'integer', description: 'Total matches before pagination.' },
            limit: { type: 'integer' },
            offset: { type: 'integer' },
            count: { type: 'integer', description: 'Results in this page.' },
            results: { type: 'array', items: { $ref: '#/components/schemas/SearchResultItem' } },
          },
        },
        SearchResultItem: {
          type: 'object',
          properties: {
            payloadType: { type: 'string', description: 'Unique name to use with /api/policy/{payloadType}.' },
            identifier: { type: 'string', description: 'The PayloadType or declaration Type to put in the profile or declaration.' },
            title: { type: 'string' },
            description: { type: 'string' },
            category: { type: 'string' },
            supportedOS: { type: 'array', items: { type: 'string' } },
            keyCount: { type: 'integer' },
            isNew: { type: 'boolean', description: 'Added in any update to the newest major OS version. newOSInfo has the versions.' },
            isDeprecated: { type: 'boolean' },
            newOSInfo: { type: 'string' },
            deprecatedOSInfo: { type: 'string' },
            removed: { type: 'object', additionalProperties: { type: 'string' }, description: 'Present only if removed: the OS version that removed it, by platform.' },
            newerEquivalents: { type: 'array', items: { type: 'string' }, description: 'payloadType of newer policies that do the same job. Kept by this site, not by Apple.' },
            detailUrl: { type: 'string', format: 'uri', description: 'GET this for the full record.' },
            matchedKeyCount: { type: 'integer', description: 'Present only when q is set: total keys matching the query.' },
            matchedKeys: {
              type: 'array',
              description: 'Present only when q is set: top matching keys (capped).',
              items: { type: 'object', properties: { key: { type: 'string' }, title: { type: 'string' } } },
            },
          },
          required: ['payloadType', 'title', 'category', 'supportedOS', 'keyCount', 'detailUrl'],
        },
        PolicyDetail: {
          type: 'object',
          description: 'Full payload definition. Keys can nest recursively, so the shape is open.',
          additionalProperties: true,
        },
        Error: {
          type: 'object',
          properties: { error: { type: 'string' } },
          required: ['error'],
        },
      },
    },
  }
}
