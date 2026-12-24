import type { SpaceAuditApi } from '@aster/spaces'
import { connectPeople } from '@aster/transport/people'
import { connectSpaceAudit } from '@aster/transport/space-audit'
import type { Server } from './guard'

export function openSpaceAudit({ token, guard }: Server): SpaceAuditApi {
  const api = connectSpaceAudit(token)
  const people = connectPeople(token)
  return {
    listMembers: (spaceId, signal) =>
      guard(people.listSpaceMembers(spaceId, signal)),
    list: (spaceId, query, cursor, signal) =>
      guard(
        api.listSpaceAudit(
          spaceId,
          {
            limit: 20,
            ...(cursor !== undefined && { cursor }),
            ...(query.eventType !== undefined && {
              eventType: query.eventType,
            }),
            ...(query.actorMemberId !== undefined && {
              actorMemberId: query.actorMemberId,
            }),
            ...(query.from !== undefined && { from: query.from }),
            ...(query.to !== undefined && { to: query.to }),
          },
          signal,
        ),
      ),
    read: (spaceId, eventId, signal) =>
      guard(api.getSpaceAuditEvent({ spaceId, eventId }, signal)),
  }
}
