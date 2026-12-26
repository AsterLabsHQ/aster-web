import * as z from 'zod/mini'
import { createTransport, type Cancellation, type Token } from './index'
import { conflicts, recordRevision } from './fields'
import {
  id,
  read,
  recordId,
  send,
  type Body,
  type Registry,
  type Schemas,
} from './operations'

const count = z.int().check(z.nonnegative())
const day = z.iso.date()
const moment = z.iso.datetime({ offset: true })
const code = z.exactOptional(z.string())
const cursor = z.exactOptional(z.string().check(z.minLength(1)))

const sprint: z.ZodMiniType<Omit<Schemas['SprintSummary'], 'status'>> =
  z.object({
    id: recordId,
    displayCode: code,
    title: z.string(),
    typeId: id,
    state: z.enum(['planned', 'active', 'completed']),
    startDate: z.exactOptional(day),
    dueDate: z.exactOptional(day),
    startedAt: z.exactOptional(moment),
    completedAt: z.exactOptional(moment),
    itemCount: count,
    completedItemCount: count,
    estimateMinutes: count,
    completedEstimateMinutes: count,
  })
const page = z.object({ items: z.array(sprint), nextCursor: cursor })

const totals: z.ZodMiniType<Schemas['SprintScopeTotals']> = z.object({
  itemCount: count,
  estimateMinutes: count,
})
const item: z.ZodMiniType<Omit<Schemas['SprintReportItem'], 'removedAt'>> =
  z.object({
    id: recordId,
    displayCode: code,
    title: z.string(),
    typeId: id,
    status: id,
    statusCategory: z.enum(['todo', 'in_progress', 'done', 'terminated']),
    estimateMinutes: z.exactOptional(count),
    scope: z.enum(['initial', 'added', 'removed']),
    completed: z.boolean(),
  })
const trendDay: z.ZodMiniType<Schemas['SprintReportDay']> = z.object({
  date: day,
  inScope: count,
  done: z.exactOptional(count),
  terminated: z.exactOptional(count),
  remaining: z.exactOptional(count),
  added: count,
  removed: count,
})
const report = z.object({
  sprint,
  committed: totals,
  added: totals,
  removed: totals,
  completed: totals,
  incomplete: totals,
  items: z.array(item),
  // The question below always asks for these.
  dailyTrend: z.array(trendDay),
  historyComplete: z.boolean(),
})

const move: z.ZodMiniType<Body<'moveSprintItems'>> = z.strictObject({
  revision: recordRevision,
  targetSprintId: z.exactOptional(recordId),
  recordIds: z.exactOptional(
    z.array(recordId).check(z.minLength(1), z.maxLength(200)),
  ),
})
const moved = z.object({
  moved: z.array(recordId),
  skipped: z.array(z.object({ id: recordId })),
  revision: recordRevision,
  remaining: z.exactOptional(z.int().check(z.positive())),
})

const recordPath = '/open/v1/projects/{projectId}/records/{recordId}'
const registry: Registry = [
  [
    'listProjectSprints',
    {
      ...read('/open/v1/projects/{projectId}/sprints'),
      query: ['limit', 'cursor', 'state', 'typeId'],
    },
  ],
  [
    'getSprintReport',
    { ...read(recordPath + '/sprint-report'), query: ['includeDailyTrend'] },
  ],
  [
    'moveSprintItems',
    {
      ...send('POST', recordPath + ':move-sprint-items', move),
      preconditions: ['workItemRevision'],
      conflicts,
    },
  ],
]

type RecordParams = { projectId: string; recordId: string }
export function connectSprints(token: Token) {
  const request = createTransport(registry, token)
  return {
    listSprints: async (
      projectId: string,
      question: {
        cursor?: string
        state?: 'planned' | 'active' | 'completed'
        typeId?: string
      },
      signal: Cancellation,
    ) => {
      const { value } = await request('listProjectSprints', {
        params: { projectId },
        query: { limit: '50', ...question },
        signal,
      })
      return page.parse(value)
    },
    readReport: async (params: RecordParams, signal: Cancellation) => {
      const { value } = await request('getSprintReport', {
        params,
        query: { includeDailyTrend: 'true' },
        signal,
      })
      return report.parse(value)
    },
    moveItems: async (params: RecordParams, body: Body<'moveSprintItems'>) => {
      const { value } = await request('moveSprintItems', { params, body })
      return moved.parse(value)
    },
  }
}
