import * as z from 'zod/mini'
import { distinct, previewHash } from './fields'
import { createTransport, type Cancellation, type Token } from './index'
import {
  id,
  moment,
  read,
  recordId,
  send,
  type Body,
  type Registry,
  type Schemas,
} from './operations'

type Selection = Omit<Body<'previewMemberHandover'>, 'previewHash'>
type Start = Body<'createMemberHandover'> & { previewHash: string }
const fields = {
  memberId: id,
  successorId: id,
  kinds: z.exactOptional(
    z
      .array(z.enum(['assignee', 'roles', 'nodeOwners']))
      .check(z.minLength(1), z.maxLength(3), z.refine(distinct)),
  ),
  typeIds: z.exactOptional(
    z.array(id).check(z.minLength(1), z.maxLength(100), z.refine(distinct)),
  ),
}
const different = (body: Selection) => body.memberId !== body.successorId
const selection: z.ZodMiniType<Selection> = z
  .strictObject(fields)
  .check(z.refine(different))
const start: z.ZodMiniType<Start> = z
  .strictObject({ ...fields, previewHash })
  .check(z.refine(different))

const uuid = recordId.check(z.lowercase())
const count = z.int().check(z.nonnegative())
const rejection: z.ZodMiniType<Schemas['RecordBatchRejection']> =
  z.strictObject({ id: uuid, code: z.string(), message: z.string() })
const rejections = z.array(rejection).check(z.maxLength(5000))
const list: z.ZodMiniType<Schemas['RecordBatchRejectionList']> = z.strictObject(
  { items: rejections },
)
const preview: z.ZodMiniType<Schemas['MemberHandoverPreview']> = z
  .strictObject({
    assigneeItems: count,
    roleItems: count,
    nodeOwnerItems: count,
    soleActiveNodeItems: count,
    hiddenItems: count,
    blockedItems: count,
    eligibleItems: count,
    rejections,
    previewHash,
  })
  .check(z.refine((plan) => plan.rejections.length <= plan.blockedItems))

// Other batches share this endpoint. Only handovers filter hidden rejections.
const batch: z.ZodMiniType<Schemas['RecordBatch']> = z
  .strictObject({
    id: uuid,
    action: z.literal('update'),
    handover: z.literal(true),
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
    z.refine(({ changedItems, rejectedItems, totalItems, status }) => {
      const tried = changedItems + rejectedItems
      return status === 'completed' ? tried === totalItems : tried <= totalItems
    }),
  )

const project = '/open/v1/projects/{projectId}'
const path = project + '/member-handovers'
const job = project + '/record-batches/{batchId}'
const registry: Registry = [
  ['previewMemberHandover', send('POST', path + ':preview', selection)],
  [
    'createMemberHandover',
    {
      ...send('POST', path, start),
      statuses: [202],
      conflicts: {
        invalid_handover_preview: 'repreview',
        handover_empty: 'repreview',
      },
    },
  ],
  ['getRecordBatch', read(job)],
  ['listRecordBatchRejections', read(job + '/rejections')],
]

export function connectHandover(token: Token) {
  const request = createTransport(registry, token)
  return {
    previewMemberHandover: async (
      projectId: string,
      body: Selection,
      signal: Cancellation,
    ) => {
      const { value } = await request('previewMemberHandover', {
        params: { projectId },
        body,
        signal,
      })
      return preview.parse(value)
    },
    createMemberHandover: async (projectId: string, body: Start) => {
      const { value } = await request('createMemberHandover', {
        params: { projectId },
        body,
      })
      return batch.parse(value)
    },
    getRecordBatch: async (
      projectId: string,
      batchId: string,
      signal: Cancellation,
    ) => {
      const { value } = await request('getRecordBatch', {
        params: { projectId, batchId: uuid.parse(batchId) },
        signal,
      })
      return batch.check(z.refine((item) => item.id === batchId)).parse(value)
    },
    listRecordBatchRejections: async (
      projectId: string,
      batchId: string,
      signal: Cancellation,
    ) => {
      const { value } = await request('listRecordBatchRejections', {
        params: { projectId, batchId: uuid.parse(batchId) },
        signal,
      })
      return list.parse(value).items
    },
  }
}
