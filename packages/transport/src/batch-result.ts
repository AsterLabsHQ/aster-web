import * as z from 'zod/mini'
import { distinct, previewHash, recordRevision } from './fields'
import { id, moment, positiveRevision, type Schemas } from './operations'
import { lifecycleAction, selected } from './batch-input'
import { batchId } from './batch-reading'

const issue = { code: z.string(), message: z.string() }
const fieldError = z.union([
  z.strictObject({ ...issue, fieldId: id }),
  z.strictObject({
    ...issue,
    property: z.enum(['title', 'assignees', 'schedule']),
  }),
])
const decision = {
  id: batchId,
  allowed: z.boolean(),
  code: z.exactOptional(z.string()),
  message: z.exactOptional(z.string()),
}
const preview = {
  configRevision: positiveRevision,
  canApply: z.boolean(),
  previewHash: z.exactOptional(previewHash),
}

function validPreview(value: Schemas['RecordBatchUpdatePreview']) {
  return (
    value.canApply === (value.previewHash !== undefined) &&
    (!value.canApply || value.items.every((item) => item.allowed))
  )
}

export const batchPreview: z.ZodMiniType<Schemas['RecordBatchUpdatePreview']> =
  z
    .object({
      ...preview,
      items: z.array(
        z.object({
          ...decision,
          willArchive: z.exactOptional(z.boolean()),
          fieldErrors: z.exactOptional(z.array(fieldError)),
        }),
      ),
    })
    .check(z.refine(validPreview))

export const batchResult: z.ZodMiniType<Schemas['WorkItemBatchResult']> =
  z.object({
    configRevision: positiveRevision,
    items: z.array(selected),
  })

export const lifecyclePreview: z.ZodMiniType<
  Schemas['RecordBatchLifecyclePreview']
> = z
  .object({
    ...preview,
    action: lifecycleAction,
    items: z.array(
      z.object({ ...decision, willChange: z.exactOptional(z.boolean()) }),
    ),
    executionOrder: z.exactOptional(
      z.array(batchId).check(z.minLength(1), z.refine(distinct)),
    ),
  })
  .check(
    z.refine((value) => {
      if (!validPreview(value)) return false
      if (!value.canApply) return value.executionOrder === undefined
      const order = new Set(value.executionOrder)
      return (
        value.items.every(
          ({ id, willChange }) => order.delete(id) === (willChange === true),
        ) && order.size === 0
      )
    }),
  )

export const lifecycleResult: z.ZodMiniType<
  Schemas['RecordBatchLifecycleResult']
> = z.object({
  action: lifecycleAction,
  configRevision: positiveRevision,
  items: z.array(
    z.strictObject({
      id: batchId,
      revision: z.exactOptional(recordRevision),
    }),
  ),
})

export const receipt: z.ZodMiniType<Schemas['RecordNodeIntentReceipt']> =
  z.strictObject({
    id: batchId,
    acceptedAt: moment,
    expiresAt: z.exactOptional(moment),
  })

export type Input = {
  expectedConfigRevision: number
  items: { id: string }[]
  action?: string
}
export type Result = {
  configRevision: number
  items: { id: string }[]
  action?: string
}
export function expectBatch({ items, action, expectedConfigRevision }: Input) {
  // Capture what we sent before awaiting the answer. Its order may differ.
  const expected = new Set(items.map(({ id }) => id))
  return (answer: Result) => {
    if (
      answer.action !== action ||
      answer.configRevision !== expectedConfigRevision ||
      answer.items.length !== expected.size ||
      answer.items.some(({ id }) => !expected.delete(id))
    )
      throw new Error('RECORDS_BATCH')
  }
}
