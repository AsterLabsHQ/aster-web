import * as z from 'zod/mini'
import { createTransport, type Cancellation, type Token } from './index'
import {
  id,
  read,
  recordId,
  type Query,
  type Registry,
  type Schemas,
} from './operations'

const day = z.iso.date()
const cursorValue = z.string().check(z.minLength(1), z.maxLength(512))
const question = z.strictObject({
  startDate: day,
  endDate: day,
  cursor: z.exactOptional(cursorValue),
}) satisfies z.ZodMiniType<
  Pick<Query<'listMyWorkTime'>, 'startDate' | 'endDate' | 'cursor'>
>

const amount = z.int().check(z.nonnegative())
const percent = z.exactOptional(
  z.string().check(z.regex(/^[0-9]+(\.[0-9]+)?$/)),
)
type Overview = Schemas['MyWorkTimeOverview']
const overview: z.ZodMiniType<
  Pick<
    Overview,
    | 'totalActualMinutes'
    | 'totalStandardMinutes'
    | 'totalAvailableMinutes'
    | 'availableSaturationPercent'
    | 'nextCursor'
  > & {
    days: Pick<
      Overview['days'][number],
      'workDate' | 'actualMinutes' | 'standardMinutes' | 'availableMinutes'
    >[]
    items: (Pick<
      Overview['items'][number],
      | 'id'
      | 'projectId'
      | 'recordId'
      | 'nodeId'
      | 'workDate'
      | 'minutes'
      | 'description'
    > & { projectName: string; recordTitle: string })[]
  }
> = z.object({
  totalActualMinutes: amount,
  totalStandardMinutes: amount,
  totalAvailableMinutes: z.exactOptional(amount),
  availableSaturationPercent: percent,
  days: z
    .array(
      z.object({
        workDate: day,
        actualMinutes: amount,
        standardMinutes: amount,
        availableMinutes: z.exactOptional(amount),
      }),
    )
    .check(z.minLength(1)),
  items: z.array(
    z.object({
      id: z.uuid(),
      projectId: id,
      projectName: z.string(),
      recordId,
      recordTitle: z.string(),
      nodeId: z.exactOptional(id),
      workDate: day,
      minutes: z.int().check(z.gte(1), z.lte(1440)),
      description: z.exactOptional(z.string()),
    }),
  ),
  nextCursor: z.exactOptional(cursorValue),
})

const registry: Registry = [
  [
    'listMyWorkTime',
    {
      ...read('/open/v1/my-work/time-entries'),
      query: ['startDate', 'endDate', 'limit', 'cursor'],
    },
  ],
]

export function connectMyTime(token: Token) {
  const request = createTransport(registry, token)
  return {
    listMyWorkTime: async (
      options: z.input<typeof question>,
      signal: Cancellation,
    ) => {
      const { startDate, endDate, cursor } = question.parse(options)
      const { value } = await request('listMyWorkTime', {
        query: {
          startDate,
          endDate,
          limit: '50',
          ...(cursor !== undefined && { cursor }),
        },
        signal,
      })
      return overview.parse(value)
    },
  }
}
