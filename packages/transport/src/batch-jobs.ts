import * as z from 'zod/mini'
import { recordRevision, uniqueIds } from './fields'
import { createTransport, type Cancellation, type Token } from './index'
import {
  positiveRevision,
  read,
  send,
  type Registry,
  type Schemas,
} from './operations'
import { background, selected } from './batch-input'
import {
  batch,
  batchId,
  batchPath,
  batchReads,
  jobPath,
  ordinaryJob,
} from './batch-reading'
import { recordSet, type RecordSet } from './record-query'

const selection: z.ZodMiniType<Schemas['RecordSelection']> = z
  .object({
    configRevision: positiveRevision,
    viewRevision: z.exactOptional(recordRevision),
    total: z.int().check(z.nonnegative()),
    items: z.array(selected).check(z.maxLength(5000), z.refine(uniqueIds)),
  })
  .check(z.refine(({ items, total }) => items.length === Math.min(total, 5000)))
const recent: z.ZodMiniType<Schemas['RecordBatchList']> = z.strictObject({
  items: z.array(batch).check(z.maxLength(20), z.refine(uniqueIds)),
})
const registry: Registry = [
  [
    'selectRecords',
    send(
      'POST',
      '/open/v1/projects/{projectId}/records:select',
      z.strictObject({ query: recordSet }),
    ),
  ],
  [
    'createRecordBatch',
    {
      ...send('POST', batchPath, background),
      preconditions: ['expectedConfigRevision'],
      statuses: [202],
      conflicts: { stale_config_revision: 'diff' },
    },
  ],
  ['listRecordBatches', read(batchPath)],
  ['cancelRecordBatch', send('POST', jobPath + ':cancel', z.undefined())],
]

export function connectBatchJobs(token: Token) {
  const request = createTransport(registry, token)
  return {
    ...batchReads(token, ordinaryJob),
    selectRecords: async (
      projectId: string,
      query: RecordSet,
      signal: Cancellation,
    ) => {
      const { value } = await request('selectRecords', {
        params: { projectId },
        body: { query },
        signal,
      })
      return selection.parse(value)
    },
    createRecordBatch: async (
      projectId: string,
      body: z.output<typeof background>,
    ) => {
      const {
        action,
        items: { length },
      } = body
      const { value } = await request('createRecordBatch', {
        params: { projectId },
        body,
      })
      return ordinaryJob
        .check(
          z.refine((job) => job.action === action && job.totalItems === length),
        )
        .parse(value)
    },
    listRecordBatches: async (projectId: string, signal: Cancellation) => {
      const { value } = await request('listRecordBatches', {
        params: { projectId },
        signal,
      })
      return recent.parse(value).items.filter((job) => job.handover !== true)
    },
    cancelRecordBatch: async (projectId: string, id: string) => {
      const { value } = await request('cancelRecordBatch', {
        params: { projectId, batchId: batchId.parse(id) },
      })
      return ordinaryJob.check(z.refine((job) => job.id === id)).parse(value)
    },
  }
}
