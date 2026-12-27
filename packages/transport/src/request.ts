import type { encodeForm } from './form'

type Condition =
  | 'workItemRevision'
  | 'expectedMappingRevision'
  | 'expectedConfigRevision'
  | 'submissionRevision'
  | 'viewRevision'
  | 'commentRevision'
  | 'lifecycleRevision'
  | 'entryRevision'
  // 0: nobody has saved the draft yet.
  | 'draftRevision'
  | 'configurationRevision'
  | 'baseProjectRevision'
  | 'attempt'
type Recovery = 'diff' | 'rebuild' | 'repreview' | 'blocked' | 'stop'

export class HttpError extends Error {
  readonly kind = 'http'
  readonly status: number
  readonly code: string
  readonly recovery: Recovery | null
  readonly requestId?: string
  constructor(
    status: number,
    code: string,
    recovery: Recovery | null,
    requestId?: string,
  ) {
    super('TRANSPORT_HTTP_' + String(status))
    this.status = status
    this.code = code
    this.recovery = recovery
    if (requestId !== undefined) this.requestId = requestId
  }
}

export type Operation = {
  browser: boolean
  // The names that may follow the path, each at most once.
  query?: readonly string[]
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  path: string
  csrf: boolean
  timeoutMs: number
  idempotency: boolean
  preconditions: readonly Condition[]
  conflicts: Readonly<Record<string, Recovery>>
  validateBody: (body: unknown) => boolean
  statuses: readonly number[]
  // Without it the body is JSON.
  encode?: typeof encodeForm
  response: 'json' | 'empty' | { readonly media: readonly string[] }
  decode: (body: unknown) => unknown
}

// What the body calls `revision`. Some are texts that nobody reads, the others count.
export const opaqueRevisions: ReadonlySet<Condition> = new Set([
  'submissionRevision',
  'viewRevision',
  'workItemRevision',
])
export const plainRevisions: ReadonlySet<Condition> = new Set([
  'commentRevision',
  'lifecycleRevision',
  'entryRevision',
  'draftRevision',
  'configurationRevision',
])
export const protectedKeys = [
  'workItemRevision',
  'submissionRevision',
  'revision',
  'expectedMappingRevision',
  'expectedConfigRevision',
  'baseProjectRevision',
  'attempt',
  'idempotencyKey',
  'Idempotency-Key',
]

// A path can end with an action, as in `/items/{itemId}:restore`.
const template =
  /^\/open(?:\/(?:[a-zA-Z0-9_-]+|\{[a-zA-Z]+\}))+(?::[a-z]+(?:-[a-z]+)*)?$/
export function address(
  path: string,
  params: Readonly<Record<string, string>> = {},
) {
  if (!template.test(path)) throw new Error('TRANSPORT_PATH')
  const values = new Map(Object.entries(params))
  const used = new Set<string>()
  const target = path.replace(/\{([a-zA-Z]+)\}/g, (_, name: string) => {
    const value = values.get(name)
    // `.` and `..` would lead to another address.
    if (value === undefined || !/^(?!\.+$)[a-zA-Z0-9_.-]{1,128}$/.test(value))
      throw new Error('TRANSPORT_PATH')
    used.add(name)
    return value
  })
  if (used.size !== values.size) throw new Error('TRANSPORT_PATH')
  return target
}
