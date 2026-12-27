import * as z from 'zod/mini'
import { uniqueIds } from './fields'
import { createTransport, type Cancellation, type Token } from './index'
import {
  moment,
  read,
  recordId,
  type Registry,
  type Schemas,
} from './operations'

export const batchId = recordId.check(z.lowercase())
const count = z.int().check(z.nonnegative())
const rejection: z.ZodMiniType<Schemas['RecordBatchRejection']> =
  z.strictObject({ id: batchId, code: z.string(), message: z.string() })
export const rejections = z
  .array(rejection)
  .check(z.maxLength(5000), z.refine(uniqueIds))
const list: z.ZodMiniType<Schemas['RecordBatchRejectionList']> = z.strictObject(
  { items: rejections },
)
export const batch: z.ZodMiniType<Schemas['RecordBatch']> = z
  .strictObject({
    id: batchId,
    action: z.enum(['update', 'transition', 'archive', 'delete']),
    handover: z.exactOptional(z.boolean()),
    status: z.enum(['queued', 'running', 'completed', 'failed', 'canceled']),
    totalItems: z.int().check(z.positive()),
    changedItems: count,
    rejectedItems: count,
    errorCode: z.exactOptional(z.string()),
    errorMessage: z.exactOptional(z.string()),
    createdAt: moment,
    finishedAt: z.exactOptional(moment),
    expiresAt: moment,
  })
  .check(
    z.refine(
      ({
        action,
        handover,
        changedItems,
        rejectedItems,
        totalItems,
        status,
      }) => {
        if (handover === true && action !== 'update') return false
        const tried = changedItems + rejectedItems
        return status === 'completed'
          ? tried === totalItems
          : tried <= totalItems
      },
    ),
  )

export const handoverJob = batch.check(
  z.refine((value) => value.handover === true),
)
export const ordinaryJob = batch.check(
  z.refine((value) => value.handover !== true),
)

export const batchPath = '/open/v1/projects/{projectId}/record-batches'
export const jobPath = batchPath + '/{batchId}'
const registry: Registry = [
  ['getRecordBatch', read(jobPath)],
  ['listRecordBatchRejections', read(jobPath + '/rejections')],
]

// Both handovers and bulk changes read the same jobs. Their notices belong to different pages.
export function batchReads(token: Token, schema: typeof batch) {
  const request = createTransport(registry, token)
  return {
    getRecordBatch: async (
      projectId: string,
      id: string,
      signal: Cancellation,
    ) => {
      const { value } = await request('getRecordBatch', {
        params: { projectId, batchId: batchId.parse(id) },
        signal,
      })
      return schema.check(z.refine((item) => item.id === id)).parse(value)
    },
    listRecordBatchRejections: async (
      projectId: string,
      id: string,
      signal: Cancellation,
    ) => {
      const { value } = await request('listRecordBatchRejections', {
        params: { projectId, batchId: batchId.parse(id) },
        signal,
      })
      return list.parse(value).items
    },
  }
}
