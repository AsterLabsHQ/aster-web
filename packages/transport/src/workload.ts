import * as z from 'zod/mini'
import { createTransport, type Cancellation, type Token } from './index'
import {
  displayKind,
  id,
  recordId,
  send,
  type Body,
  type Registry,
} from './operations'

// Minutes as a decimal number.
const minutes = z.string().check(z.regex(/^\d+(?:\.\d+)?$/))
const count = z.int().check(z.nonnegative())
// One number for each of the asked days.
const daily = z.exactOptional(z.array(count))
const workloadAnswer = z.object({
  days: z.array(
    z.object({
      date: z.iso.date(),
      working: z.boolean(),
      availableMinutes: count,
    }),
  ),
  members: z.array(
    z.object({
      memberId: id,
      name: z.string(),
      scheduledCount: count,
      incompleteCount: count,
      unscheduledCount: count,
      allocatedMinutes: z.exactOptional(minutes),
      dailyMinutes: daily,
      availableMinutes: daily,
    }),
  ),
  items: z.array(
    z.object({
      memberId: id,
      projectId: id,
      projectName: z.string(),
      recordId,
      recordTitle: z.string(),
      kind: displayKind,
      nodeId: z.exactOptional(id),
      name: z.string(),
      scheduleStatus: displayKind,
      plannedStartDate: z.exactOptional(z.iso.date()),
      plannedDueDate: z.exactOptional(z.iso.date()),
      estimatedMinutes: z.exactOptional(count),
      allocatedMinutes: z.exactOptional(minutes),
      segments: z.array(
        z.object({
          startDate: z.exactOptional(z.iso.date()),
          dueDate: z.exactOptional(z.iso.date()),
          estimatedMinutes: z.exactOptional(count),
        }),
      ),
    }),
  ),
  nextCursor: z.exactOptional(z.string().check(z.minLength(1))),
})
const workloadPage = workloadAnswer.check(
  z.refine(({ days, members }) =>
    members.every(({ dailyMinutes, availableMinutes }) =>
      [dailyMinutes, availableMinutes].every(
        (values) => values === undefined || values.length === days.length,
      ),
    ),
  ),
)
const workloadQuery: z.ZodMiniType<
  Pick<
    Body<'querySpaceWorkloadTimeline'>,
    | 'scope'
    | 'memberIds'
    | 'dateRange'
    | 'search'
    | 'includeUnscheduled'
    | 'onlyScheduledMembers'
    | 'memberSort'
    | 'limit'
    | 'cursor'
  >
> = z.strictObject({
  scope: z.literal('team'),
  memberIds: z.exactOptional(
    z.array(id).check(z.minLength(1), z.maxLength(100)),
  ),
  dateRange: z.strictObject({
    startDate: z.iso.date(),
    endDate: z.iso.date(),
  }),
  search: z.exactOptional(z.string().check(z.minLength(1), z.maxLength(200))),
  includeUnscheduled: z.boolean(),
  onlyScheduledMembers: z.boolean(),
  memberSort: z.exactOptional(
    z.enum([
      'allocated_minutes_asc',
      'allocated_minutes_desc',
      'scheduled_work_items_asc',
      'scheduled_work_items_desc',
    ]),
  ),
  limit: z.int().check(z.gte(1), z.lte(200)),
  cursor: z.exactOptional(z.string().check(z.minLength(1))),
})

const registry: Registry = [
  [
    'querySpaceWorkloadTimeline',
    // It only reads, but the question is too long for an address.
    send(
      'POST',
      '/open/v1/spaces/{spaceId}/workload-timeline:query',
      workloadQuery,
    ),
  ],
]

export function connectWorkload(token: Token) {
  const request = createTransport(registry, token)
  return {
    queryWorkload: async (
      spaceId: string,
      body: z.input<typeof workloadQuery>,
      signal: Cancellation,
    ) => {
      const { value } = await request('querySpaceWorkloadTimeline', {
        params: { spaceId },
        body,
        signal,
      })
      return workloadPage.parse(value)
    },
  }
}
