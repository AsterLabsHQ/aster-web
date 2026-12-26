import * as z from 'zod/mini'
import type { operations } from './contract'
import { createTransport, type Cancellation, type Token } from './index'
import {
  displayKind,
  moment,
  read,
  remove,
  send,
  type Body,
  type Registry,
  type Schemas,
} from './operations'

type ResponseOf<
  Name extends 'listOwnSessions' | 'listOwnIdentityLinks' | 'getSignInMethods',
> = operations[Name]['responses'][200]['content']['application/json']

const uuid = z.uuid()
const sessions: z.ZodMiniType<ResponseOf<'listOwnSessions'>> = z.object({
  items: z
    .array(
      z.object({
        id: uuid,
        current: z.boolean(),
        method: displayKind,
        signedInAt: moment,
        expiresAt: moment,
      }),
    )
    .check(z.maxLength(100)),
})
const methods: z.ZodMiniType<ResponseOf<'getSignInMethods'>> = z.object({
  password: z.boolean(),
  tenantName: z.string(),
  connections: z.array(z.object({ id: uuid, name: z.string() })),
})
const links: z.ZodMiniType<ResponseOf<'listOwnIdentityLinks'>> = z.object({
  items: z.array(
    z.object({
      connectionId: uuid,
      connectionName: z.string(),
      linkedAt: moment,
    }),
  ),
})
const link: z.ZodMiniType<Body<'startOwnIdentityLink'>> = z.strictObject({
  connectionId: uuid,
})
const start: z.ZodMiniType<Schemas['ConnectionStart']> = z.object({
  // This address becomes a top-level navigation. No credentials in the authority.
  url: z
    .url({ protocol: /^https$/ })
    .check(z.regex(/^https:\/\/[^@/\\?#\s]+(?:[/?#][^\\\s]*)?$/i)),
  expiresAt: moment,
})

const devices = '/open/v1/me/sessions'
const services = '/open/v1/me/identity-links'
const registry: Registry = [
  ['listOwnSessions', read(devices)],
  ['endOwnSession', remove(devices + '/{sessionId}')],
  [
    'endOtherOwnSessions',
    { ...remove(devices + ':end-others'), method: 'POST' },
  ],
  ['getSignInMethods', read('/open/v1/auth/methods')],
  ['listOwnIdentityLinks', read(services)],
  ['startOwnIdentityLink', send('POST', services, link)],
  ['removeOwnIdentityLink', remove(services + '/{connectionId}')],
]

export function connectSecurity(token: Token) {
  const request = createTransport(registry, token)
  return {
    listOwnSessions: async (signal: Cancellation) => {
      const { value } = await request('listOwnSessions', { signal })
      return sessions.parse(value).items
    },
    endOwnSession: async (sessionId: string) => {
      await request('endOwnSession', {
        params: { sessionId: uuid.parse(sessionId) },
      })
    },
    endOtherOwnSessions: async () => {
      await request('endOtherOwnSessions')
    },
    getSignInMethods: async (signal: Cancellation) => {
      const { value } = await request('getSignInMethods', { signal })
      return methods.parse(value)
    },
    listOwnIdentityLinks: async (signal: Cancellation) => {
      const { value } = await request('listOwnIdentityLinks', { signal })
      return links.parse(value).items
    },
    startOwnIdentityLink: async (body: Body<'startOwnIdentityLink'>) => {
      const { value } = await request('startOwnIdentityLink', { body })
      return start.parse(value)
    },
    removeOwnIdentityLink: async (connectionId: string) => {
      await request('removeOwnIdentityLink', {
        params: { connectionId: uuid.parse(connectionId) },
      })
    },
  }
}
