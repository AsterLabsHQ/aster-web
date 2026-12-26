import * as z from 'zod/mini'
import { createTransport, HttpError, type Cancellation } from './index'
import {
  accepts,
  common,
  empty,
  id,
  json,
  moment,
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
  const token = () => csrf
  const request = createTransport(registry, token)
  return {
    token,
    // `null`: nobody is signed in.
    readSession: async (signal: Cancellation) => {
      try {
        const { value } = await request('getMemberSession', { signal })
        const { tenantId, memberId, name, login, tenantAdmin, csrfToken } =
          memberSession.parse(value)
        // A newer reading owns the token once this one is cancelled.
        if (!signal.aborted) csrf = csrfToken
        return {
          tenantId,
          memberId,
          name,
          tenantAdmin,
          ...(login !== undefined && { login }),
        }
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
    changePassword: async (body: Body<'changeOwnPassword'>) => {
      await request('changeOwnPassword', { body })
    },
  }
}
