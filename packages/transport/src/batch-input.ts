import * as z from 'zod/mini'
import {
  changedTitle,
  changedValues,
  previewHash,
  recordRevision,
  schedule,
  uniqueIds,
} from './fields'
import { id, positiveRevision, recordId, type Schemas } from './operations'
import { batchId } from './batch-reading'

const reference = { id: batchId, revision: recordRevision }
export const selected = z.strictObject(reference)

const values = z.exactOptional(
  changedValues.check(z.refine((entries) => Object.keys(entries).length <= 80)),
)
const fields = {
  values,
  schedule: z.exactOptional(schedule),
  assigneeIds: z.exactOptional(z.array(id)),
}
function editing({
  values,
  schedule,
  assigneeIds,
}: Pick<Schemas['RecordBatchUpdateInput'], keyof typeof fields>) {
  return (
    schedule !== undefined ||
    assigneeIds !== undefined ||
    (values !== undefined && Object.keys(values).length > 0)
  )
}

const update = z.strictObject({
  ...reference,
  title: z.exactOptional(changedTitle),
  ...fields,
}) satisfies z.ZodMiniType<Schemas['RecordBatchUpdateItem']>
const updates = z.strictObject({
  expectedConfigRevision: positiveRevision,
  items: z
    .array(update)
    .check(z.minLength(1), z.maxLength(500), z.refine(uniqueIds)),
  ...fields,
})
// A shared assignment and individual changes must never compete for a field.
function consistent(batch: z.output<typeof updates>) {
  const shared = editing(batch)
  return batch.items.every(
    (item) => (item.title !== undefined || editing(item)) !== shared,
  )
}
export const recordUpdates = updates.check(z.refine(consistent))
export const confirmedUpdates = z
  .extend(updates, { previewHash })
  .check(z.refine(consistent))

export const placement = z.union([
  z.strictObject({ beforeId: recordId }),
  z.strictObject({ afterId: recordId }),
]) satisfies z.ZodMiniType<Schemas['RecordPlacement']>
export type Placement = z.output<typeof placement>
export function anchor(place: Placement) {
  return 'beforeId' in place ? place.beforeId : place.afterId
}
const step = { status: id, transitionValues: values }
const move = z.strictObject({ ...reference, ...step }) satisfies z.ZodMiniType<
  Schemas['RecordBatchTransitionItem']
>
const transitions = z.strictObject({
  expectedConfigRevision: positiveRevision,
  items: z
    .array(move)
    .check(z.minLength(1), z.maxLength(50), z.refine(uniqueIds)),
  placement: z.exactOptional(placement),
})
function validPlacement(batch: z.output<typeof transitions>) {
  const place = batch.placement
  return !place || !batch.items.some((item) => item.id === anchor(place))
}
export const recordTransitions = transitions.check(z.refine(validPlacement))
export const confirmedTransitions = z
  .extend(transitions, { previewHash })
  .check(z.refine(validPlacement))

const node = { ...reference, nodeId: id, attempt: z.int().check(z.positive()) }
const command = z.union([
  z.strictObject({ ...node, action: z.literal('confirm'), values }),
  z.strictObject({
    ...node,
    action: z.literal('return'),
    targetNodeId: id,
    reason: z.string().check(
      z.refine((value) => {
        const length = Array.from(value.trim()).length
        return length > 0 && length <= 1000
      }),
    ),
  }),
]) satisfies z.ZodMiniType<Schemas['RecordBatchNodeActionItem']>
export const nodeActions = z.strictObject({
  expectedConfigRevision: positiveRevision,
  items: z
    .array(command)
    .check(z.minLength(1), z.maxLength(50), z.refine(uniqueIds)),
})

export const lifecycleAction = z.enum([
  'archive',
  'restore',
  'delete',
  'recover',
])
export const lifecycle = z.strictObject({
  action: lifecycleAction,
  expectedConfigRevision: positiveRevision,
  items: z
    .array(selected)
    .check(z.minLength(1), z.maxLength(50), z.refine(uniqueIds)),
})

const many = {
  expectedConfigRevision: positiveRevision,
  items: z
    .array(selected)
    .check(z.minLength(1), z.maxLength(5000), z.refine(uniqueIds)),
}
export const background = z.union([
  z
    .strictObject({ ...many, action: z.enum(['update']), ...fields })
    .check(z.refine(editing)),
  z.strictObject({ ...many, action: z.enum(['transition']), ...step }),
  z.strictObject({ ...many, action: z.enum(['archive', 'delete']) }),
]) satisfies z.ZodMiniType<Schemas['RecordBatchInput']>
