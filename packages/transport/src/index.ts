import * as z from 'zod/mini'

async function json(response: Response) {
  const media = response.headers.get('Content-Type')
  if (
    media === null ||
    !/^application\/json(?:\s*;\s*charset\s*=\s*(?:utf-8|"utf-8"))?$/i.test(
      media,
    )
  )
    throw new Error('TRANSPORT_MEDIA')
  const bytes = await response.arrayBuffer()
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    const value: unknown = JSON.parse(text)
    return value
  } catch {
    throw new Error('TRANSPORT_JSON')
  }
}

const configSchema = z.object({
  deployment: z.enum(['cloud', 'private']),
  locale: z.enum(['en', 'zh-CN']),
})
export async function loadConfig() {
  const response = await fetch('/runtime-config.json', {
    credentials: 'omit',
    cache: 'no-store',
    redirect: 'error',
    mode: 'same-origin',
    signal: AbortSignal.timeout(5000),
  })
  if (response.status !== 200) throw new Error('CONFIG_MISSING')
  return configSchema.parse(await json(response))
}

type Condition =
  | 'workItemRevision'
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
  response: 'json' | 'empty'
  decode: (body: unknown) => unknown
}
// The signal of a caller that compiles without the DOM types.
export type Cancellation = Pick<AbortSignal, 'aborted'>
type RequestOptions = {
  body?: unknown
  idempotencyKey?: string
  // One value for each name in braces in the path of the operation.
  params?: Readonly<Record<string, string>>
  // A list repeats its name for each value.
  query?: Readonly<Record<string, string | readonly string[]>>
  signal?: Cancellation
}

// What the body calls `revision`. Some are texts that nobody reads, the others count.
const opaqueRevisions: ReadonlySet<Condition> = new Set([
  'submissionRevision',
  'viewRevision',
  'workItemRevision',
])
const plainRevisions: ReadonlySet<Condition> = new Set([
  'commentRevision',
  'lifecycleRevision',
  'entryRevision',
  'draftRevision',
  'configurationRevision',
])
const protectedKeys = [
  'workItemRevision',
  'submissionRevision',
  'revision',
  'expectedConfigRevision',
  'baseProjectRevision',
  'attempt',
  'idempotencyKey',
  'Idempotency-Key',
]
function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

// A path can end with an action, as in `/items/{itemId}:restore`.
const template =
  /^\/open(?:\/(?:[a-zA-Z0-9_-]+|\{[a-zA-Z]+\}))+(?::[a-z]+(?:-[a-z]+)*)?$/
function address(path: string, params: Readonly<Record<string, string>> = {}) {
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

function search(
  allowed: readonly string[] = [],
  query: NonNullable<RequestOptions['query']> = {},
) {
  if (!Object.keys(query).every((name) => allowed.includes(name)))
    throw new Error('TRANSPORT_QUERY')
  const text = new URLSearchParams(
    Object.entries(query).flatMap(([name, value]) =>
      (typeof value === 'string' ? [value] : value).map((one) => [name, one]),
    ),
  ).toString()
  return text && '?' + text
}

function validate(operation: Operation, input: RequestOptions['body']) {
  if (operation.method === 'GET' && input !== undefined)
    throw new Error('TRANSPORT_BODY')
  if (!Number.isSafeInteger(operation.timeoutMs) || operation.timeoutMs <= 0)
    throw new Error('TRANSPORT_TIMEOUT')
  const payload = input === undefined ? undefined : JSON.stringify(input)
  const body: unknown = payload === undefined ? undefined : JSON.parse(payload)
  if (input !== undefined && payload === undefined)
    throw new Error('TRANSPORT_BODY')
  const expected = new Set<string>()
  for (const field of operation.preconditions) {
    const opaque = opaqueRevisions.has(field)
    const key = opaque || plainRevisions.has(field) ? 'revision' : field
    if (expected.has(key) || !isObject(body) || !Object.hasOwn(body, key))
      throw new Error('TRANSPORT_PRECONDITION')
    expected.add(key)
    const value = body[key]
    const valid = opaque
      ? typeof value === 'string' && Boolean(value.trim())
      : typeof value === 'number' &&
        Number.isSafeInteger(value) &&
        (value > 0 || (value === 0 && field === 'draftRevision'))
    if (!valid) throw new Error('TRANSPORT_PRECONDITION')
  }
  if (
    isObject(body) &&
    protectedKeys.some((key) => !expected.has(key) && Object.hasOwn(body, key))
  )
    throw new Error('TRANSPORT_PRECONDITION')
  if (!operation.validateBody(body)) throw new Error('TRANSPORT_BODY')
  return payload
}

function setGuard(
  headers: Headers,
  name: string,
  value: string | undefined,
  rule: string,
) {
  if (typeof value !== 'string' || !value.trim()) throw new Error(rule)
  try {
    headers.set(name, value)
  } catch {
    throw new Error(rule)
  }
  if (headers.get(name) !== value) throw new Error(rule)
}

// Reads the CSRF token of the session that is open now.
export type Token = () => string | undefined

export function createTransport(
  registry: Iterable<readonly [string, Operation]>,
  token: Token,
) {
  // Own an immutable dispatch table.
  const operations = Object.freeze(
    Object.fromEntries(
      Array.from(
        registry,
        ([
          id,
          { preconditions, conflicts, statuses, query = [], ...descriptor },
        ]) =>
          [
            id,
            Object.freeze({
              ...descriptor,
              preconditions: Object.freeze([...preconditions]),
              conflicts: Object.freeze({ ...conflicts }),
              statuses: Object.freeze([...statuses]),
              query: Object.freeze([...query]),
            }),
          ] as const,
      ),
    ),
  )
  return async function request(
    operationId: string,
    options: RequestOptions = {},
  ) {
    const operation = operations[operationId]
    if (!Object.hasOwn(operations, operationId) || operation?.browser !== true)
      throw new Error('TRANSPORT_DENIED')
    const { idempotencyKey, body, params, query, signal: caller } = options
    if (caller !== undefined && !(caller instanceof AbortSignal))
      throw new Error('TRANSPORT_SIGNAL')
    const headers = new Headers({ Accept: 'application/json' })
    if (operation.idempotency)
      setGuard(headers, 'Idempotency-Key', idempotencyKey, 'TRANSPORT_KEY')
    else if (idempotencyKey !== undefined) throw new Error('TRANSPORT_KEY')
    const path =
      address(operation.path, params) + search(operation.query, query)
    const payload = validate(operation, body)
    if (operation.csrf)
      setGuard(headers, 'X-CSRF-Token', token(), 'TRANSPORT_CSRF')
    if (payload !== undefined) headers.set('Content-Type', 'application/json')
    const timeout = AbortSignal.timeout(operation.timeoutMs)
    const signal = caller ? AbortSignal.any([timeout, caller]) : timeout
    signal.throwIfAborted()
    const response = await fetch(path, {
      method: operation.method,
      headers,
      mode: 'same-origin',
      credentials: 'same-origin',
      redirect: 'error',
      cache: 'no-store',
      signal,
      body: payload ?? null,
    })
    if (!response.ok) {
      const error = await json(response)
      signal.throwIfAborted()
      if (!isObject(error)) throw new Error('TRANSPORT_ERROR')
      const { code, message, requestId, details } = error
      if (
        typeof code !== 'string' ||
        typeof message !== 'string' ||
        (requestId !== undefined && typeof requestId !== 'string') ||
        (details !== undefined && !isObject(details))
      )
        throw new Error('TRANSPORT_ERROR')
      const recovery = operation.conflicts[code]
      throw new HttpError(
        response.status,
        code,
        response.status === 409 &&
          Object.hasOwn(operation.conflicts, code) &&
          recovery !== undefined
          ? recovery
          : null,
        requestId,
      )
    }
    if (!operation.statuses.includes(response.status))
      throw new Error('TRANSPORT_STATUS')
    let value: unknown
    switch (operation.response) {
      case 'json':
        value = await json(response)
        break
      case 'empty':
        if (
          response.headers.has('Content-Type') ||
          (await response.arrayBuffer()).byteLength !== 0
        )
          throw new Error('TRANSPORT_EMPTY')
        break
      default:
        throw new Error('TRANSPORT_MEDIA')
    }
    signal.throwIfAborted()
    return {
      state: response.status === 202 ? 'accepted' : 'confirmed',
      value: operation.decode(value),
    } as const
  }
}
