import * as z from 'zod/mini'
import { distinct, uniqueIds } from './fields'
import { createTransport, type Cancellation, type Token } from './index'
import {
  id,
  moment,
  projectRole,
  read,
  remove,
  send,
  spaceRole,
  type Body,
  type Registry,
  type Schemas,
} from './operations'

const invitationId = z.uuid()
const grant = z.union([
  z.strictObject({ spaceId: id, role: spaceRole }),
  z.strictObject({ projectId: id, role: projectRole }),
]) satisfies z.ZodMiniType<Schemas['InvitationRoleGrant']>
const grants = z
  .array(grant)
  .check(
    z.refine((rows) =>
      distinct(
        rows.map((row) =>
          'spaceId' in row
            ? 'space/' + row.spaceId
            : 'project/' + row.projectId,
        ),
      ),
    ),
  )
const address = z
  .string()
  .check(z.minLength(3), z.maxLength(254), z.regex(/^[^@\s]+@[^@\s]+$/u))
const invitation = z.object({
  id: invitationId,
  target: address,
  roleGrants: grants,
  invitedBy: z.object({ id, name: z.string() }),
  status: z.enum(['pending', 'expired', 'accepted', 'declined', 'revoked']),
  createdAt: moment,
  expiresAt: moment,
}) satisfies z.ZodMiniType<Schemas['TenantInvitation']>
const cursorText = z.string().check(z.minLength(1), z.maxLength(512))
const items = z.array(invitation).check(z.refine(uniqueIds))
const page = z.object({ items, nextCursor: z.exactOptional(cursorText) })
const sent = z.object({ items: items.check(z.minLength(1), z.maxLength(50)) })
const input = z.strictObject({
  targets: z.array(address).check(
    z.minLength(1),
    z.maxLength(50),
    z.refine((values) => distinct(values.map((value) => value.toLowerCase()))),
  ),
  roleGrants: z.exactOptional(grants.check(z.maxLength(20))),
}) satisfies z.ZodMiniType<Body<'createTenantInvitations'>>
type Batch = {
  targets: readonly string[]
  roleGrants?: readonly z.infer<typeof grant>[]
}
const list = '/open/v1/tenant/invitations'
const one = list + '/{invitationId}'
const registry: Registry = [
  ['listTenantInvitations', { ...read(list), query: ['limit', 'cursor'] }],
  [
    'createTenantInvitations',
    { ...send('POST', list, input), statuses: [201] },
  ],
  ['resendTenantInvitation', send('POST', one + ':resend', z.undefined())],
  ['revokeTenantInvitation', remove(one)],
]

// Schema errors can quote input. Keep addresses and server messages inside this boundary.
function checked<T>(schema: z.ZodMiniType<T>, value: unknown) {
  const result = schema.safeParse(value)
  if (!result.success) throw new Error('INVITATION_RESPONSE')
  return result.data
}
const conflict = z.object({ target: address })
type Refused = {
  code: 'already_tenant_member' | 'invitation_pending'
  refusedIndex: number
}
function refused(
  targets: readonly string[],
  status: number,
  code: string,
  details: unknown,
): Refused | undefined {
  if (
    status !== 409 ||
    (code !== 'already_tenant_member' && code !== 'invitation_pending')
  )
    return undefined
  const { target } = checked(conflict, details)
  const refusedIndex = targets.indexOf(target.toLowerCase())
  if (refusedIndex < 0) throw new Error('INVITATION_CONFLICT')
  return { code, refusedIndex }
}
export function connectInvitations(token: Token) {
  const request = createTransport(registry, token)
  return {
    async listTenantInvitations(
      cursor: string | undefined,
      signal: Cancellation,
    ) {
      const { value } = await request('listTenantInvitations', {
        query: {
          limit: '50',
          ...(cursor !== undefined && { cursor: cursorText.parse(cursor) }),
        },
        signal,
      })
      return checked(page, value)
    },
    async createTenantInvitations(body: Batch) {
      const targets = body.targets.map((target) => target.toLowerCase())
      let rejection: Refused | undefined
      try {
        const { value } = await request('createTenantInvitations', {
          body,
          onRefusal: (status, code, details) => {
            rejection = refused(targets, status, code, details)
          },
        })
        const result = checked(sent, value).items
        const returned = new Set(
          result.map((item) => item.target.toLowerCase()),
        )
        if (
          result.length !== targets.length ||
          !targets.every((target) => returned.has(target))
        )
          throw new Error('INVITATION_BATCH')
        return result
      } catch (error) {
        if (rejection) return rejection
        throw error
      }
    },
    async resendTenantInvitation(id: string) {
      const { value } = await request('resendTenantInvitation', {
        params: { invitationId: invitationId.parse(id) },
      })
      const result = checked(invitation, value)
      if (result.id !== id) throw new Error('INVITATION_ID')
      return result
    },
    async revokeTenantInvitation(id: string) {
      await request('revokeTenantInvitation', {
        params: { invitationId: invitationId.parse(id) },
      })
    },
  }
}
