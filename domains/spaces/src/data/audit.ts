import type { CancellationSignal, Reading } from '@aster/platform'
import type { Member, SpaceRole } from './members'

export type SpaceAuditActor = {
  readonly kind: 'member' | 'system' | 'cross_space'
  readonly memberId?: string
  readonly name?: string
}

type SpaceAuditResource = {
  readonly type: string
  readonly id: string
}

export type SpaceAuditEntry = {
  readonly id: string
  readonly type: string
  readonly occurredAt: string
  readonly actor: SpaceAuditActor
  readonly resource?: SpaceAuditResource
}

type SpaceAuditSnapshot = {
  readonly name?: string
  readonly baseTimeZone?: string
  readonly showLateNodes?: boolean
  readonly active?: boolean
  readonly approverMemberIds?: readonly string[]
  readonly memberIds?: readonly string[]
  readonly departmentIds?: readonly string[]
}

type SpaceAuditDetails = {
  readonly changedFields?: readonly string[]
  readonly before?: SpaceAuditSnapshot
  readonly after?: SpaceAuditSnapshot
  readonly memberId?: string
  readonly action?: string
  // An added member had no role before, a removed one has none after: ''.
  readonly previousRole?: string
  readonly role?: string
  readonly status?: string
}

export type SpaceAuditDetail = SpaceAuditEntry & {
  readonly details: SpaceAuditDetails
}

type SpaceAuditPage = {
  readonly items: readonly SpaceAuditEntry[]
  readonly nextCursor?: string
}

export type SpaceAuditQuery = {
  readonly eventType?: string
  readonly actorMemberId?: string
  readonly from?: string
  readonly to?: string
}

export type SpaceAuditApi = {
  readonly listMembers: (
    spaceId: string,
    signal: CancellationSignal,
  ) => Promise<readonly Member<SpaceRole>[]>
  // Null: this person may not read the log any more.
  readonly list: (
    spaceId: string,
    query: SpaceAuditQuery,
    cursor: string | undefined,
    signal: CancellationSignal,
  ) => Promise<SpaceAuditPage | null>
  readonly read: (
    spaceId: string,
    eventId: string,
    signal: CancellationSignal,
  ) => Promise<SpaceAuditDetail | null>
}

export function auditMembersReading(
  api: SpaceAuditApi,
  spaceId: string,
): Reading<readonly Member<SpaceRole>[]> {
  return {
    kind: 'metadata',
    staleTime: 60_000,
    name: ['space-members', spaceId],
    read: (signal) => api.listMembers(spaceId, signal),
  }
}

export function auditListReading(
  api: SpaceAuditApi,
  spaceId: string,
  query: SpaceAuditQuery,
  onLost: () => void,
) {
  return {
    kind: 'window' as const,
    staleTime: 0,
    name: ['space-audit', spaceId, query] as const,
    read: async (
      cursor: string | undefined,
      signal: CancellationSignal,
    ): Promise<SpaceAuditPage & { readonly at: number }> => {
      const page = await api.list(spaceId, query, cursor, signal)
      if (page === null) onLost()
      return { ...(page ?? { items: [] }), at: Date.now() }
    },
  }
}

export function auditEventReading(
  api: SpaceAuditApi,
  spaceId: string,
  eventId: string,
  onLost: () => void,
): Reading<SpaceAuditDetail | null> {
  return {
    kind: 'detail',
    staleTime: 120_000,
    name: ['space-audit-event', spaceId, eventId],
    read: async (signal) => {
      const event = await api.read(spaceId, eventId, signal)
      if (event === null) onLost()
      return event
    },
  }
}
