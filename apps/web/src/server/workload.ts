import { connectPeople } from '@aster/transport/people'
import { connectWorkload } from '@aster/transport/workload'
import type { WorkloadApi } from '@aster/work-items'
import type { Server } from './guard'

export function openWorkload({ token, guard }: Server): WorkloadApi {
  const api = connectWorkload(token)
  const people = connectPeople(token)
  return {
    listMembers: (spaceId, signal) =>
      guard(people.listSpaceMembers(spaceId, signal)),
    query: (
      spaceId,
      { memberIds, dateRange, search, onlyScheduled, order },
      cursor,
      signal,
    ) =>
      guard(
        api.queryWorkload(
          spaceId,
          {
            scope: 'team',
            ...(memberIds.length > 0 && { memberIds: [...memberIds] }),
            dateRange,
            ...(search !== '' && { search }),
            includeUnscheduled: true,
            onlyScheduledMembers: onlyScheduled,
            memberSort: order,
            limit: 200,
            ...(cursor !== undefined && { cursor }),
          },
          signal,
        ),
      ),
  }
}
