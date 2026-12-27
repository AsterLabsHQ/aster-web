import * as z from 'zod/mini'
import { distinct, statusCategory } from './fields'
import { id, type Schemas } from './operations'

// A default in the schema need not be present on the wire.
type Predicate = Schemas['AutomationConditions'][number]
type Condition = Omit<Predicate, 'operator'> &
  Partial<Pick<Predicate, 'operator'>>
const scalar = z.union([z.boolean(), z.number(), z.string()])
const labels = z
  .array(
    z
      .string()
      .check(
        z.refine((text) => text.length > 0 && Array.from(text).length <= 128),
      ),
  )
  .check(z.minLength(1), z.maxLength(50))
const condition: z.ZodMiniType<Condition> = z
  .strictObject({
    fieldId: z.exactOptional(id),
    property: z.exactOptional(
      z.enum(['status', 'assignee', 'type', 'due_date']),
    ),
    operator: z.exactOptional(
      z.enum([
        'eq',
        'ne',
        'gt',
        'lt',
        'contains',
        'any_of',
        'none_of',
        'is_empty',
        'is_set',
      ]),
    ),
    equals: z.exactOptional(scalar),
    value: z.exactOptional(
      z.union([
        z.boolean(),
        z.number(),
        z.string().check(z.refine((text) => Array.from(text).length <= 1000)),
        labels,
      ]),
    ),
  })
  .check(
    z.refine(({ fieldId, property, operator, equals, value }) => {
      if ((fieldId === undefined) === (property === undefined)) return false
      if (operator === 'is_empty' || operator === 'is_set')
        return equals === undefined && value === undefined
      return (equals === undefined) !== (value === undefined)
    }),
  )
export const conditions = z.array(condition).check(z.maxLength(20))

export const ids = z
  .array(id)
  .check(z.minLength(1), z.maxLength(50), z.refine(distinct))
const offset = z.int().check(z.gte(-365), z.lte(365))
const dateWindow: z.ZodMiniType<
  Schemas['AutomationCollectionDateWindowFilter']
> = z
  .strictObject({
    kind: z.literal('date_window'),
    source: z.enum([
      'planned_start_date',
      'planned_due_date',
      'date_field',
      'node_completed_date',
      'node_planned_start_date',
      'node_planned_due_date',
    ]),
    fromDays: offset,
    toDays: offset,
    fieldId: z.exactOptional(id),
    workflowId: z.exactOptional(id),
    nodeId: z.exactOptional(id),
  })
  .check(
    z.refine(({ source, fromDays, toDays, fieldId, workflowId, nodeId }) => {
      const node = source.startsWith('node_')
      return (
        fromDays <= toDays &&
        (source === 'date_field') === (fieldId !== undefined) &&
        node === (workflowId !== undefined) &&
        node === (nodeId !== undefined)
      )
    }),
  )
const operator = z.enum(['in', 'not_in'])
const filter: z.ZodMiniType<Schemas['AutomationCollectionFilter']> = z.union([
  z.strictObject({
    kind: z.literal('status'),
    operator,
    workflowId: z.exactOptional(id),
    statusIds: ids,
  }),
  z.strictObject({
    kind: z.literal('status_category'),
    operator,
    categories: z
      .array(statusCategory)
      .check(z.minLength(1), z.maxLength(3), z.refine(distinct)),
  }),
  z.strictObject({
    kind: z.enum(['active_node', 'workflow_node']),
    workflowId: id,
    nodeIds: ids,
  }),
  dateWindow,
])
const period = z.int().check(z.gte(1), z.lte(365))
const localTime = z.string().check(z.regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/))
const timeZone = z.string().check(z.minLength(1), z.maxLength(128))
const calendar = {
  frequency: z.enum(['day', 'week', 'month']),
  every: period,
  startDate: z.iso.date(),
  endDate: z.exactOptional(z.iso.date()),
  localTime,
  timeZone,
  weekday: z.exactOptional(z.int().check(z.gte(1), z.lte(7))),
  monthDay: z.exactOptional(
    z.union([z.literal(-1), z.int().check(z.gte(1), z.lte(31))]),
  ),
}
function validSchedule({
  frequency,
  weekday,
  monthDay,
  startDate,
  endDate,
}: Schemas['AutomationSchedule']) {
  return (
    (frequency === 'week') === (weekday !== undefined) &&
    (frequency === 'month') === (monthDay !== undefined) &&
    (endDate === undefined || startDate <= endDate)
  )
}
const collection = z
  .strictObject({
    ...calendar,
    filters: z.exactOptional(z.array(filter).check(z.maxLength(20))),
  })
  .check(z.refine(validSchedule))
const schedule = z.strictObject(calendar).check(z.refine(validSchedule))
const deadline = z.strictObject({
  source: z.enum([
    'planned_due_date',
    'date_field',
    'node_planned_start',
    'node_planned_due',
  ]),
  offsetDays: z.exactOptional(offset),
  localTime,
  timeZone,
  recurrence: z.exactOptional(
    z.strictObject({
      everyDays: period,
      stopWhen: z.exactOptional(conditions.check(z.minLength(1))),
    }),
  ),
}) satisfies z.ZodMiniType<
  Pick<Schemas['AutomationDeadline'], 'source' | 'localTime' | 'timeZone'>
>

type Trigger = Omit<Schemas['AutomationTrigger'], 'deadline'> & {
  deadline?: z.output<typeof deadline>
}
function validSelectors(trigger: Trigger) {
  const { eventType, typeId, fieldId, statusId, nodeId, nodeIds, workflowId } =
    trigger
  const recurring = eventType === 'automation.recurring_scheduled'
  if (
    recurring !== (typeId === undefined) ||
    recurring !== (trigger.schedule !== undefined) ||
    (eventType === 'work_item.date_reached') !==
      (trigger.deadline !== undefined) ||
    (eventType === 'work_item.dwell_elapsed') !==
      (trigger.dwell !== undefined) ||
    (eventType === 'automation.collection_scheduled') !==
      (trigger.collection !== undefined) ||
    (nodeId !== undefined && nodeIds !== undefined)
  )
    return false

  const noNode = nodeId === undefined && nodeIds === undefined
  if (trigger.deadline) {
    const { source } = trigger.deadline
    return (
      statusId === undefined &&
      (source === 'date_field') === (fieldId !== undefined) &&
      (source.startsWith('node_')
        ? workflowId !== undefined
        : noNode && workflowId === undefined)
    )
  }
  if (fieldId !== undefined && eventType !== 'work_item.updated') return false
  if (trigger.dwell)
    return trigger.dwell.source === 'status'
      ? statusId !== undefined && noNode
      : statusId === undefined && workflowId !== undefined
  if (recurring || trigger.collection)
    return statusId === undefined && noNode && workflowId === undefined
  return nodeIds === undefined
}

export const trigger: z.ZodMiniType<Trigger> = z
  .strictObject({
    eventType: z.enum([
      'work_item.created',
      'work_item.updated',
      'work_item.status_changed',
      'work_item.assignees_changed',
      'work_item.node_activated',
      'work_item.node_completed',
      'work_item.date_reached',
      'work_item.dwell_elapsed',
      'automation.collection_scheduled',
      'automation.recurring_scheduled',
    ]),
    typeId: z.exactOptional(id),
    fieldId: z.exactOptional(id),
    statusId: z.exactOptional(id),
    nodeId: z.exactOptional(id),
    nodeIds: z.exactOptional(ids),
    workflowId: z.exactOptional(id),
    includeImported: z.exactOptional(z.boolean()),
    deadline: z.exactOptional(deadline),
    dwell: z.exactOptional(
      z.strictObject({
        source: z.enum(['status', 'node']),
        durationMinutes: z.int().check(z.gte(1), z.lte(525_600)),
      }),
    ),
    collection: z.exactOptional(collection),
    schedule: z.exactOptional(schedule),
  })
  .check(z.refine(validSelectors))
