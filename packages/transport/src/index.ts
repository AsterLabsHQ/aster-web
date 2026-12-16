import { z } from 'zod'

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
  | 'attempt'
type Recovery = 'diff' | 'rebuild' | 'repreview' | 'blocked' | 'stop'

export class ContractDriftError extends Error {
  readonly kind = 'contract-drift'
  readonly pointer: string
  constructor(pointer = '') {
    super('CONTRACT_DRIFT')
    this.pointer = pointer
  }
}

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
type RequestOptions = {
  body?: unknown
  idempotencyKey?: string
  signal?: AbortSignal
}

export type Validator = {
  (value: unknown): boolean
  errors?: readonly { keyword: string; instancePath: string }[] | null
}

export class ContractViolationError extends Error {
  readonly kind = 'contract-violation'
  constructor(message: string, pointer: string) {
    super(message)
    this.pointer = pointer
  }
  readonly pointer: string
}

export function validateContract(
  validate: Validator,
  value: unknown,
  message: 'SDK_REQUEST' | 'SDK_RESPONSE' | 'TRANSPORT_ERROR',
) {
  if (validate(value)) return
  throw new ContractViolationError(
    message,
    validate.errors?.[0]?.instancePath ?? '',
  )
}

const protectedKeys = [
  'workItemRevision',
  'submissionRevision',
  'revision',
  'expectedConfigRevision',
  'attempt',
  'idempotencyKey',
  'Idempotency-Key',
]
function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function validate(operation: Operation, input: RequestOptions['body']) {
  // Only canonical, registry-owned paths can reach the gateway.
  if (!/^\/open\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(operation.path))
    throw new Error('TRANSPORT_PATH')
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
    const opaque =
      field === 'submissionRevision' || field === 'workItemRevision'
    const key = opaque ? 'revision' : field
    if (expected.has(key) || !isObject(body) || !Object.hasOwn(body, key))
      throw new Error('TRANSPORT_PRECONDITION')
    expected.add(key)
    const value = body[key]
    const valid = opaque
      ? typeof value === 'string' && Boolean(value.trim())
      : typeof value === 'number' && Number.isSafeInteger(value) && value > 0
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

export function createTransport(
  registry: ReadonlyMap<string, Operation>,
  csrf: () => string | undefined,
  validateError: Validator,
) {
  // Freezing a Map does not prevent set/delete. Own an immutable dispatch table.
  const operations = Object.freeze(
    Object.fromEntries(
      Array.from(
        registry,
        ([id, { preconditions, conflicts, statuses, ...descriptor }]) =>
          [
            id,
            Object.freeze({
              ...descriptor,
              preconditions: Object.freeze([...preconditions]),
              conflicts: Object.freeze({ ...conflicts }),
              statuses: Object.freeze([...statuses]),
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
    const { idempotencyKey, body, signal: caller } = options
    const headers = new Headers({ Accept: 'application/json' })
    if (operation.idempotency)
      setGuard(headers, 'Idempotency-Key', idempotencyKey, 'TRANSPORT_KEY')
    else if (idempotencyKey !== undefined) throw new Error('TRANSPORT_KEY')
    const payload = validate(operation, body)
    if (operation.csrf)
      setGuard(headers, 'X-CSRF-Token', csrf(), 'TRANSPORT_CSRF')
    if (payload !== undefined) headers.set('Content-Type', 'application/json')
    const timeout = AbortSignal.timeout(operation.timeoutMs)
    const signal = caller ? AbortSignal.any([timeout, caller]) : timeout
    signal.throwIfAborted()
    const response = await fetch(operation.path, {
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
      validateContract(validateError, error, 'TRANSPORT_ERROR')
      const { code, requestId } = error as { code: string; requestId?: string }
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
