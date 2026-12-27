import * as z from 'zod/mini'
import { distinct, uniqueIds, lifecycleGrants, recordRevision } from './fields'
import { createTransport, type Cancellation, type Token } from './index'
import { anchor, placement, type Placement } from './batch-input'
import { inlineBatches } from './batch-direct'
import {
  empty,
  id,
  positiveRevision,
  recordId,
  send,
  type Body,
  type Registry,
  type Schemas,
} from './operations'
import {
  readGroups,
  recordGrouping,
  recordPage,
  recordQuery,
  type Query,
} from './record-query'
export { connectDirectBatches } from './batch-direct'
export { connectBatchJobs } from './batch-jobs'
export { connectSavedViews } from './saved-views'
export type { RecordSet } from './record-query'

function records(max: number) {
  return z.strictObject({
    recordIds: z
      .array(recordId)
      .check(z.minLength(1), z.maxLength(max), z.refine(distinct)),
  })
}
const reason = {
  code: z.exactOptional(z.string()),
  message: z.exactOptional(z.string()),
}
const capabilities: z.ZodMiniType<Schemas['RecordCapabilities']> = z.object({
  configRevision: positiveRevision,
  items: z.array(
    z
      .object({
        id: recordId,
        ...reason,
        actions: z
          .array(
            z.enum([
              'update',
              'batchUpdate',
              'transition',
              'export',
              ...lifecycleGrants,
            ]),
          )
          .check(z.refine(distinct)),
        writableFieldIds: z.array(id).check(z.refine(distinct)),
      })
      .check(
        z.refine(
          ({ actions, writableFieldIds }) =>
            actions.includes('update') || writableFieldIds.length === 0,
        ),
      ),
  ),
})
const reference = z.object({ id, name: z.string() })
const nodeTarget: z.ZodMiniType<Schemas['RecordNodeTarget']> = z
  .object({
    ...reason,
    node: reference,
    attempt: z.int().check(z.positive()),
    revision: z.exactOptional(recordRevision),
    action: z.enum(['confirm', 'return']),
    returnTo: z.exactOptional(reference),
    allowed: z.boolean(),
    waits: z.exactOptional(z.boolean()),
    status: z.exactOptional(id),
    opens: z.exactOptional(z.array(reference)),
    hasForm: z.exactOptional(z.boolean()),
    requiresForm: z.exactOptional(z.boolean()),
    requiresConclusion: z.exactOptional(z.boolean()),
  })
  .check(
    z.refine(
      (target) =>
        target.allowed === (target.revision !== undefined) &&
        (target.action === 'return') === (target.returnTo !== undefined),
    ),
  )
const transitionTargets: z.ZodMiniType<Schemas['RecordTransitionTargets']> =
  z.object({
    configRevision: positiveRevision,
    items: z.array(
      z.object({
        id: recordId,
        ...reason,
        status: z.exactOptional(id),
        batchAllowed: z.boolean(),
        nodeTargets: z.exactOptional(z.array(nodeTarget)),
        targets: z
          .array(
            z.object({
              status: id,
              allowed: z.boolean(),
              hasForm: z.exactOptional(z.boolean()),
              requiresForm: z.exactOptional(z.boolean()),
              willArchive: z.exactOptional(z.boolean()),
              ...reason,
            }),
          )
          .check(
            z.refine((targets) =>
              distinct(targets.map(({ status }) => status)),
            ),
          ),
      }),
    ),
  })

const recordRank = z
  .strictObject({
    recordIds: z
      .array(recordId)
      .check(z.minLength(1), z.maxLength(50), z.refine(distinct)),
    placement,
  })
  .check(
    z.refine((input) => !input.recordIds.includes(anchor(input.placement))),
  ) satisfies z.ZodMiniType<Body<'rankRecords'>>

const path = '/open/v1/projects/{projectId}/records'
const registry: Registry = [
  ['queryRecords', send('POST', path + ':query', recordQuery)],
  ['groupRecords', send('POST', path + ':group', recordGrouping)],
  [
    'rankRecords',
    {
      ...send('POST', path + ':rank', recordRank),
      ...empty,
      conflicts: { stale_record_placement: 'rebuild' },
    },
  ],
  [
    'listRecordCapabilities',
    send('POST', path + ':capabilities', records(100)),
  ],
  [
    'listRecordTransitionTargets',
    send('POST', path + '/batch-transition:targets', records(50)),
  ],
]

export function connectRecordList(token: Token) {
  const request = createTransport(registry, token)
  async function forRecords<Answer extends { items: { id: string }[] }>(
    operation: 'listRecordCapabilities' | 'listRecordTransitionTargets',
    schema: z.ZodMiniType<Answer>,
    projectId: string,
    recordIds: readonly string[],
    signal: Cancellation,
  ) {
    const { value } = await request(operation, {
      params: { projectId },
      body: { recordIds },
      signal,
    })
    const answer = schema.parse(value)
    if (
      answer.items.length !== recordIds.length ||
      answer.items.some(({ id }, index) => id !== recordIds.at(index))
    )
      throw new Error('RECORDS_IDS')
    return answer
  }
  return {
    ...inlineBatches(token),
    groupRecords: async (
      projectId: string,
      body: z.output<typeof recordGrouping>,
      signal: Cancellation,
    ) => {
      const { value } = await request('groupRecords', {
        params: { projectId },
        body,
        signal,
      })
      return readGroups(value, body)
    },
    rankRecords: async (
      projectId: string,
      body: { recordIds: readonly string[]; placement: Placement },
    ) => {
      await request('rankRecords', { params: { projectId }, body })
      return undefined
    },
    queryRecords: async (
      projectId: string,
      body: Query,
      signal: Cancellation,
    ) => {
      const { value } = await request('queryRecords', {
        params: { projectId },
        body,
        signal,
      })
      const page = recordPage.parse(value)
      if (page.items.length > body.limit || !uniqueIds(page.items))
        throw new Error('RECORDS_WINDOW')
      return page
    },
    listRecordCapabilities: (
      projectId: string,
      recordIds: readonly string[],
      signal: Cancellation,
    ) =>
      forRecords(
        'listRecordCapabilities',
        capabilities,
        projectId,
        recordIds,
        signal,
      ),
    listRecordTransitionTargets: (
      projectId: string,
      recordIds: readonly string[],
      signal: Cancellation,
    ) =>
      forRecords(
        'listRecordTransitionTargets',
        transitionTargets,
        projectId,
        recordIds,
        signal,
      ),
  }
}
