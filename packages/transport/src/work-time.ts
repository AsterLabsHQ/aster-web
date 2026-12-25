import * as z from 'zod/mini'
import { createTransport, type Cancellation, type Token } from './index'
import {
  common,
  id,
  json,
  nothing,
  positiveRevision,
  read,
  send,
  type Body,
  type Query,
  type Registry,
  type Schemas,
} from './operations'

const workDate = z.iso.date()
const minutes = z.int().check(z.gte(1), z.lte(1440))
const description = z.exactOptional(z.string().check(z.maxLength(2000)))

const workTimeEntry: z.ZodMiniType<
  Pick<
    Schemas['WorkTimeEntry'],
    'id' | 'workDate' | 'minutes' | 'description' | 'revision' | 'nodeId'
  >
> = z.object({
  id: z.uuid(),
  workDate,
  minutes,
  description,
  revision: positiveRevision,
  nodeId: z.exactOptional(id),
})

const workTimeEntryPage = z.object({
  items: z.array(workTimeEntry),
  nextCursor: z.exactOptional(z.string().check(z.minLength(1))),
})

const workTimeSummaryGroup: z.ZodMiniType<
  Pick<
    Schemas['WorkTimeSummaryGroup'],
    'memberId' | 'totalMinutes' | 'entryCount'
  >
> = z.object({
  memberId: z.exactOptional(id),
  totalMinutes: z.int().check(z.nonnegative()),
  entryCount: z.int().check(z.positive()),
})

const workTimeSummary: z.ZodMiniType<
  Pick<Schemas['WorkTimeSummary'], 'totalMinutes' | 'entryCount'> & {
    groups: Pick<
      Schemas['WorkTimeSummaryGroup'],
      'memberId' | 'totalMinutes' | 'entryCount'
    >[]
  }
> = z.object({
  totalMinutes: z.int().check(z.nonnegative()),
  entryCount: z.int().check(z.nonnegative()),
  groups: z.array(workTimeSummaryGroup),
})

const newWorkTimeEntry: z.ZodMiniType<Body<'createWorkTimeEntry'>> =
  z.strictObject({
    workDate,
    minutes,
    description,
    nodeId: z.exactOptional(id),
  })

const updatedWorkTimeEntry: z.ZodMiniType<Body<'updateWorkTimeEntry'>> =
  z.strictObject({
    revision: positiveRevision,
    workDate,
    minutes,
    description,
  })

const entriesPath =
  '/open/v1/projects/{projectId}/records/{recordId}/time-entries'
type RecordParams = { projectId: string; recordId: string }

const registry: Registry = [
  [
    'workTimeSummary',
    { ...read(entriesPath + '/summary'), query: ['groupBy'] },
  ],
  ['listWorkTimeEntries', { ...read(entriesPath), query: ['cursor', 'limit'] }],
  [
    'createWorkTimeEntry',
    {
      ...send('POST', entriesPath, newWorkTimeEntry),
      statuses: [201],
      idempotency: true,
    },
  ],
  [
    'updateWorkTimeEntry',
    {
      ...send('PUT', entriesPath + '/{entryId}', updatedWorkTimeEntry),
      preconditions: ['entryRevision'],
    },
  ],
  [
    'voidWorkTimeEntry',
    {
      ...common,
      ...json,
      method: 'DELETE',
      path: entriesPath + '/{entryId}',
      query: ['revision'],
      csrf: true,
      validateBody: nothing,
    },
  ],
]

export function connectWorkTime(token: Token) {
  const request = createTransport(registry, token)
  return {
    workTimeSummary: async (
      params: RecordParams,
      query: Pick<Query<'workTimeSummary'>, 'groupBy'>,
      signal: Cancellation,
    ) => {
      const { value } = await request('workTimeSummary', {
        params,
        query: query.groupBy === undefined ? {} : { groupBy: query.groupBy },
        signal,
      })
      return workTimeSummary.parse(value)
    },
    listWorkTimeEntries: async (
      params: RecordParams,
      { cursor, limit = 20 }: { cursor?: string; limit?: number },
      signal: Cancellation,
    ) => {
      const { value } = await request('listWorkTimeEntries', {
        params,
        query: {
          limit: String(limit),
          ...(cursor !== undefined && { cursor }),
        },
        signal,
      })
      return workTimeEntryPage.parse(value)
    },
    createWorkTimeEntry: async (
      params: RecordParams,
      idempotencyKey: string,
      body: Body<'createWorkTimeEntry'>,
    ) => {
      const { value } = await request('createWorkTimeEntry', {
        params,
        idempotencyKey,
        body,
      })
      return workTimeEntry.parse(value)
    },
    updateWorkTimeEntry: async (
      params: RecordParams & { entryId: string },
      body: Body<'updateWorkTimeEntry'>,
    ) => {
      const { value } = await request('updateWorkTimeEntry', { params, body })
      return workTimeEntry.parse(value)
    },
    voidWorkTimeEntry: async (
      params: RecordParams & { entryId: string },
      revision: number,
    ) => {
      const valid = positiveRevision.parse(revision)
      const { value } = await request('voidWorkTimeEntry', {
        params,
        query: { revision: String(valid) },
      })
      return workTimeEntry.parse(value)
    },
  }
}
