import * as z from 'zod/mini'
import { createTransport, type Cancellation, type Token } from './index'
import {
  common,
  id,
  json,
  moment,
  nothing,
  placeName,
  read,
  send,
  type Body,
  type Registry,
  type Schemas,
} from './operations'

const tenantRole = z.enum(['member', 'admin', 'owner'])
const memberLogin = z
  .string()
  .check(z.regex(/^[a-zA-Z][a-zA-Z0-9._+-]{2,253}$/))
const tenantMember: z.ZodMiniType<
  Pick<
    Schemas['TenantMember'],
    | 'id'
    | 'kind'
    | 'name'
    | 'active'
    | 'status'
    | 'tenantRole'
    | 'login'
    | 'loginActivated'
    | 'lastLoginAt'
  >
> = z.object({
  id,
  kind: z.enum(['human', 'agent']),
  name: z.string(),
  active: z.boolean(),
  status: z.enum(['active', 'suspended', 'left']),
  tenantRole,
  login: z.nullable(z.string()),
  loginActivated: z.boolean(),
  lastLoginAt: z.nullable(moment),
})
const tenantMembers = z.object({ items: z.array(tenantMember) })
const passwordSetup: z.ZodMiniType<
  Pick<Schemas['PasswordSetup'], 'url' | 'expiresAt' | 'login' | 'token'>
> = z.object({
  url: z.string().check(z.minLength(1)),
  expiresAt: moment,
  login: z.string().check(z.minLength(1)),
  token: z.string().check(z.minLength(1)),
})
const newTenantMember: z.ZodMiniType<{
  kind: 'human'
  name: string
  login: string
}> = z.strictObject({
  kind: z.literal('human'),
  name: placeName,
  login: memberLogin,
})
const tenantMemberActive: z.ZodMiniType<Body<'setTenantMemberActive'>> =
  z.strictObject({ active: z.boolean() })
const tenantMemberRole: z.ZodMiniType<Body<'setTenantMemberRole'>> =
  z.strictObject({ role: tenantRole })
const tenantMemberLogin: z.ZodMiniType<Body<'setTenantMemberLogin'>> =
  z.strictObject({ login: memberLogin })

const tenantMembersPath = '/open/v1/tenant/members'
const tenantMemberPath = tenantMembersPath + '/{memberId}'

const registry: Registry = [
  ['listTenantMembers', read(tenantMembersPath)],
  [
    'createTenantMember',
    { ...send('POST', tenantMembersPath, newTenantMember), statuses: [201] },
  ],
  [
    'setTenantMemberActive',
    send('PUT', tenantMemberPath + '/active', tenantMemberActive),
  ],
  [
    'setTenantMemberRole',
    send('PUT', tenantMemberPath + '/role', tenantMemberRole),
  ],
  [
    'setTenantMemberLogin',
    send('PUT', tenantMemberPath + '/login', tenantMemberLogin),
  ],
  [
    'issuePasswordSetup',
    {
      ...common,
      ...json,
      method: 'POST',
      path: tenantMemberPath + '/password-setup',
      csrf: true,
      statuses: [201],
      validateBody: nothing,
    },
  ],
]

export function connectDirectory(token: Token) {
  const request = createTransport(registry, token)
  return {
    listTenantMembers: async (signal: Cancellation) => {
      const { value } = await request('listTenantMembers', { signal })
      return tenantMembers.parse(value).items
    },
    createTenantMember: async (body: z.input<typeof newTenantMember>) => {
      const { value } = await request('createTenantMember', { body })
      return tenantMember.parse(value)
    },
    setTenantMemberActive: async (
      memberId: string,
      body: Body<'setTenantMemberActive'>,
    ) => {
      const { value } = await request('setTenantMemberActive', {
        params: { memberId },
        body,
      })
      return tenantMember.parse(value)
    },
    setTenantMemberRole: async (
      memberId: string,
      body: Body<'setTenantMemberRole'>,
    ) => {
      const { value } = await request('setTenantMemberRole', {
        params: { memberId },
        body,
      })
      return tenantMember.parse(value)
    },
    setTenantMemberLogin: async (
      memberId: string,
      body: Body<'setTenantMemberLogin'>,
    ) => {
      const { value } = await request('setTenantMemberLogin', {
        params: { memberId },
        body,
      })
      return tenantMember.parse(value)
    },
    issuePasswordSetup: async (memberId: string) => {
      const { value } = await request('issuePasswordSetup', {
        params: { memberId },
      })
      // Keep the raw token out of page state.
      const { url, expiresAt } = passwordSetup.parse(value)
      return { url, expiresAt }
    },
  }
}
