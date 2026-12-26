import * as z from 'zod/mini'
import { createTransport, type Cancellation, type Token } from './index'
import {
  displayKind,
  id,
  moment,
  read,
  type Registry,
  type Schemas,
} from './operations'

const spaceAuditActor: z.ZodMiniType<
  Pick<Schemas['SpaceAuditActor'], 'memberId' | 'name'> & { kind: string }
> = z.object({
  kind: displayKind,
  memberId: z.exactOptional(id),
  name: z.exactOptional(z.string()),
})
const spaceAuditResource: z.ZodMiniType<
  Pick<Schemas['SpaceAuditResource'], 'type' | 'id' | 'name'>
> = z.object({
  type: id,
  id,
  name: z.exactOptional(z.string()),
})
const spaceAuditEntryFields = {
  id,
  type: id,
  occurredAt: moment,
  actor: spaceAuditActor,
  resource: z.exactOptional(spaceAuditResource),
}
const spaceAuditEntry: z.ZodMiniType<
  Pick<Schemas['SpaceAuditEntry'], 'id' | 'type' | 'occurredAt'> & {
    actor: z.output<typeof spaceAuditActor>
    resource?: z.output<typeof spaceAuditResource>
  }
> = z.object(spaceAuditEntryFields)
const spaceAuditPage = z.object({
  items: z.array(spaceAuditEntry),
  nextCursor: z.exactOptional(
    z.string().check(z.minLength(1), z.maxLength(512)),
  ),
})
const ids = z.exactOptional(z.array(id))
const snapshot = z.exactOptional(
  z.object({
    name: z.exactOptional(z.string()),
    baseTimeZone: z.exactOptional(z.string()),
    showLateNodes: z.exactOptional(z.boolean()),
    active: z.exactOptional(z.boolean()),
    approverMemberIds: ids,
    memberIds: ids,
    departmentIds: ids,
  }),
)
// The contract leaves the details open, so a word that is new here is no mistake.
const spaceAuditDetails = z.object({
  changedFields: z.exactOptional(z.array(z.string())),
  before: snapshot,
  after: snapshot,
  memberId: z.exactOptional(id),
  action: z.exactOptional(z.string()),
  previousRole: z.exactOptional(z.string()),
  role: z.exactOptional(z.string()),
  status: z.exactOptional(z.string()),
})
const spaceAuditDetail = z.object({
  ...spaceAuditEntryFields,
  details: spaceAuditDetails,
})

const spaceAuditPath = '/open/v1/spaces/{spaceId}/audit'

const registry: Registry = [
  [
    'listSpaceAudit',
    {
      ...read(spaceAuditPath),
      query: ['limit', 'cursor', 'eventType', 'actorMemberId', 'from', 'to'],
    },
  ],
  ['getSpaceAuditEvent', read(spaceAuditPath + '/{eventId}')],
]

export function connectSpaceAudit(token: Token) {
  const request = createTransport(registry, token)
  return {
    listSpaceAudit: async (
      spaceId: string,
      {
        limit = 20,
        cursor,
        eventType,
        actorMemberId,
        from,
        to,
      }: {
        limit?: number
        cursor?: string
        eventType?: string
        actorMemberId?: string
        from?: string
        to?: string
      },
      signal: Cancellation,
    ) => {
      const { value } = await request('listSpaceAudit', {
        params: { spaceId },
        query: {
          limit: String(limit),
          ...(cursor !== undefined && { cursor }),
          ...(eventType !== undefined && { eventType }),
          ...(actorMemberId !== undefined && { actorMemberId }),
          ...(from !== undefined && { from }),
          ...(to !== undefined && { to }),
        },
        signal,
      })
      return spaceAuditPage.parse(value)
    },
    getSpaceAuditEvent: async (
      params: { spaceId: string; eventId: string },
      signal: Cancellation,
    ) => {
      const { value } = await request('getSpaceAuditEvent', { params, signal })
      return spaceAuditDetail.parse(value)
    },
  }
}
