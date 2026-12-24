import type { SpaceAuditApi } from '@aster/spaces'
import { HttpError } from '@aster/transport'
import { connectPeople } from '@aster/transport/people'
import { connectSpaceAudit } from '@aster/transport/space-audit'
import type { Server } from './guard'

// Null instead of an error when the server refuses with one of these.
async function unless<Value>(
  refused: readonly number[],
  answer: Promise<Value>,
) {
  try {
    return await answer
  } catch (error) {
    if (error instanceof HttpError && refused.includes(error.status))
      return null
    throw error
  }
}

export function openSpaceAudit({ token, guard }: Server): SpaceAuditApi {
  const api = connectSpaceAudit(token)
  const people = connectPeople(token)
  return {
    listMembers: (spaceId, signal) =>
      guard(people.listSpaceMembers(spaceId, signal)),
    list: (spaceId, query, cursor, signal) =>
      unless(
        [403, 404],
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
      ),
    read: (spaceId, eventId, signal) =>
      unless(
        [403],
        guard(api.getSpaceAuditEvent({ spaceId, eventId }, signal)),
      ),
  }
}
