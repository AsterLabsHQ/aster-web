import * as z from 'zod/mini'
import { createTransport, HttpError, type Cancellation } from './index'
import {
  accepts,
  common,
  empty,
  id,
  json,
  moment,
  nothing,
  read,
  remove,
  send,
  type Body,
  type Registry,
  type Schemas,
} from './operations'

const memberSession: z.ZodMiniType<Schemas['MemberSession']> = z.object({
  tenantId: id,
  memberId: id,
  name: z.string(),
  login: z.exactOptional(z.string()),
  canChangePassword: z.exactOptional(z.boolean()),
  tenantAdmin: z.boolean(),
  expiresAt: moment,
  renewableUntil: moment,
  // It goes into a header.
  csrfToken: z.string().check(z.regex(/^[\x21-\x7e]+$/)),
})
const invitation: z.ZodMiniType<Schemas['PasswordSetupInvitation']> = z.object({
  tenantName: z.string().check(z.minLength(1)),
  memberName: z.string().check(z.minLength(1)),
  login: z.string().check(z.minLength(1)),
  expiresAt: z.string(),
})
const secret = z.string().check(z.minLength(1))
const credentials: z.ZodMiniType<Body<'createPasswordSession'>> =
  z.strictObject({
    login: z.string().check(z.minLength(1), z.maxLength(254)),
    password: secret,
  })
const setupToken: z.ZodMiniType<Body<'inspectPasswordSetup'>> = z.strictObject({
  token: secret,
})
const newPassword: z.ZodMiniType<Body<'completePasswordSetup'>> =
  z.strictObject({
    token: secret,
    password: secret,
  })
const passwordChange: z.ZodMiniType<Body<'changeOwnPassword'>> = z.strictObject(
  {
    currentPassword: secret,
    newPassword: secret,
  },
)
const session = '/open/v1/auth/session'

const registry: Registry = [
  ['getMemberSession', read(session)],
  [
    'renewMemberSession',
    {
      ...common,
      ...json,
      method: 'POST',
      path: session + ':renew',
      csrf: true,
      validateBody: nothing,
    },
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
  ['logoutMemberSession', remove(session)],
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
  [
    'changeOwnPassword',
    { ...send('PUT', '/open/v1/me/password', passwordChange), ...empty },
  ],
]

// The calls around the session. Its CSRF token stays in here.
export function connectSession() {
  let csrf: string | undefined
  let lifetime: { expiresAt: number; renewableUntil: number } | undefined
  const token = () => csrf
  const request = createTransport(registry, token)
  function forget() {
    csrf = undefined
    lifetime = undefined
  }
  // A background check may be retried while the current session is still valid.
  async function inspect(
    operation: 'getMemberSession' | 'renewMemberSession',
    signal: Cancellation,
    background: boolean,
  ) {
    try {
      const { value } = await request(operation, { signal })
      const { csrfToken, expiresAt, renewableUntil, ...principal } =
        memberSession.parse(value)
      const end = Date.parse(expiresAt)
      const limit = Date.parse(renewableUntil)
      if (
        !Number.isFinite(end) ||
        !Number.isFinite(limit) ||
        end > limit ||
        (operation === 'renewMemberSession' &&
          (csrfToken !== csrf || limit !== lifetime?.renewableUntil))
      )
        throw new Error('TRANSPORT_SESSION')
      // A newer reading owns the token once this one is cancelled.
      if (!signal.aborted) {
        csrf = csrfToken
        lifetime = { expiresAt: end, renewableUntil: limit }
      }
      return principal
    } catch (error) {
      const ended = error instanceof HttpError && error.status === 401
      if (!signal.aborted && (ended || !background)) forget()
      if (ended) return null
      throw error
    }
  }
  return {
    token,
    lifetime: () => lifetime,
    // `null`: nobody is signed in.
    readSession: (signal: Cancellation) =>
      inspect('getMemberSession', signal, false),
    checkSession: (signal: Cancellation) =>
      inspect('getMemberSession', signal, true),
    renewSession: (signal: Cancellation) =>
      inspect('renewMemberSession', signal, true),
    signIn: async (body: Body<'createPasswordSession'>) => {
      await request('createPasswordSession', { body })
    },
    signOut: async () => {
      await request('logoutMemberSession')
      forget()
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
    changePassword: async (body: Body<'changeOwnPassword'>) => {
      await request('changeOwnPassword', { body })
    },
  }
}
