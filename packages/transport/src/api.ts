import { z } from 'zod'
import type { components, operations } from './contract'
import {
  createTransport,
  HttpError,
  type Cancellation,
  type Operation,
} from './index'

type Schemas = components['schemas']
type Body<Id extends keyof operations> = operations[Id] extends {
  requestBody: { content: { 'application/json': infer Json } }
}
  ? Json
  : never

const id = z.string().regex(/^[a-zA-Z0-9_.-]{1,128}$/)
const memberSession: z.ZodType<Schemas['MemberSession']> = z.object({
  tenantId: id,
  memberId: id,
  name: z.string(),
  tenantAdmin: z.boolean(),
  expiresAt: z.string(),
  // It goes into a header.
  csrfToken: z.string().regex(/^[\x21-\x7e]+$/),
})
const invitation: z.ZodType<Schemas['PasswordSetupInvitation']> = z.object({
  tenantName: z.string().min(1),
  memberName: z.string().min(1),
  login: z.string().min(1),
  expiresAt: z.string(),
})

const secret = z.string().min(1)
const credentials: z.ZodType<Body<'createPasswordSession'>> = z.strictObject({
  login: z.string().min(1).max(254),
  password: secret,
})
const setupToken: z.ZodType<Body<'inspectPasswordSetup'>> = z.strictObject({
  token: secret,
})
const newPassword: z.ZodType<Body<'completePasswordSetup'>> = z.strictObject({
  token: secret,
  password: secret,
})

const common = {
  browser: true,
  csrf: false,
  timeoutMs: 15_000,
  idempotency: false,
  preconditions: [],
  conflicts: {},
} as const
const nothing = (body: unknown) => body === undefined
const accepts = (schema: z.ZodType) => (body: unknown) =>
  schema.safeParse(body).success
// Each call below reads the value with the schema of its answer.
const json = {
  response: 'json',
  statuses: [200],
  decode: (value: unknown) => value,
} as const
const empty = {
  response: 'empty',
  statuses: [204],
  decode: () => undefined,
} as const

const session = '/open/v1/auth/session'
const registry = new Map<keyof operations, Operation>([
  [
    'getMemberSession',
    { ...common, ...json, method: 'GET', path: session, validateBody: nothing },
  ],
  [
    'createPasswordSession',
    {
      ...common,
      ...empty,
      method: 'POST',
      path: session,
      validateBody: accepts(credentials),
    },
  ],
  [
    'logoutMemberSession',
    {
      ...common,
      ...empty,
      method: 'DELETE',
      path: session,
      csrf: true,
      validateBody: nothing,
    },
  ],
  [
    'inspectPasswordSetup',
    {
      ...common,
      ...json,
      method: 'POST',
      path: '/open/v1/auth/password-setup:inspect',
      validateBody: accepts(setupToken),
    },
  ],
  [
    'completePasswordSetup',
    {
      ...common,
      ...empty,
      method: 'POST',
      path: '/open/v1/auth/password-setup:complete',
      validateBody: accepts(newPassword),
    },
  ],
])

// The calls of the public API. The CSRF token of the session stays in here.
export function createApi() {
  let csrf: string | undefined
  const request = createTransport(registry, () => csrf)
  return {
    // `null`: nobody is signed in.
    readSession: async (signal: Cancellation) => {
      try {
        const { value } = await request('getMemberSession', { signal })
        const { tenantId, memberId, csrfToken } = memberSession.parse(value)
        // A newer reading owns the token once this one is cancelled.
        if (!signal.aborted) csrf = csrfToken
        return { tenantId, memberId }
      } catch (error) {
        if (!signal.aborted) csrf = undefined
        if (error instanceof HttpError && error.status === 401) return null
        throw error
      }
    },
    signIn: async (body: Body<'createPasswordSession'>) => {
      await request('createPasswordSession', { body })
    },
    signOut: async () => {
      await request('logoutMemberSession')
      csrf = undefined
    },
    inspectInvitation: async (
      body: Body<'inspectPasswordSetup'>,
      signal: Cancellation,
    ) => {
      const { value } = await request('inspectPasswordSetup', { body, signal })
      return invitation.parse(value)
    },
    setPassword: async (body: Body<'completePasswordSetup'>) => {
      await request('completePasswordSetup', { body })
    },
  }
}
