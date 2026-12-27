import * as z from 'zod/mini'
import { id, moment, recordId, type Schemas } from './operations'

export function distinct(values: readonly string[]) {
  return new Set(values).size === values.length
}

export function uniqueIds(items: readonly { id: string }[]) {
  return distinct(items.map(({ id }) => id))
}

export const scalar = z.union([
  z.string(),
  z.boolean(),
  z.number(),
  z
    .array(z.string().check(z.minLength(1), z.maxLength(128)))
    .check(z.maxLength(100), z.refine(distinct)),
  z
    .strictObject({ startDate: z.iso.date(), endDate: z.iso.date() })
    .check(z.refine(({ startDate, endDate }) => startDate <= endDate)),
])
export const fieldValue: z.ZodMiniType<Schemas['FieldValue']> = z.union([
  scalar,
  z
    .array(
      z.record(id, scalar).check(
        z.refine((group) => {
          const count = Object.keys(group).length
          return count > 0 && count <= 16
        }),
      ),
    )
    .check(z.maxLength(50)),
])
export const changedValues = z.record(id, z.nullable(fieldValue))

export const fieldKind: z.ZodMiniType<Schemas['FieldKind']> = z.enum([
  'text',
  'rich_text',
  'number',
  'select',
  'boolean',
  'multi_select',
  'tags',
  'percentage',
  'date',
  'date_range',
  'url',
  'member',
  'multi_member',
  'attachment',
  'compound',
  'formula',
])
// The published color of a status, also when the item keeps an older workflow.
export const statusColor = z.exactOptional(
  z.enum([
    'gray',
    'red',
    'orange',
    'yellow',
    'green',
    'teal',
    'blue',
    'purple',
    'pink',
    'brown',
  ]),
)
// A default of false does not require the server to send the flag.
type Option = Schemas['FieldOption']
export type FieldOption = Pick<Option, 'id' | 'label' | 'parentId' | 'color'> &
  Partial<Pick<Option, 'disabled'>>
const fieldName = z.string().check(
  z.minLength(1),
  z.refine((text) => Array.from(text).length <= 120),
)
export const option = {
  id,
  label: fieldName,
  color: statusColor,
  disabled: z.exactOptional(z.boolean()),
  parentId: z.exactOptional(id),
}

type Format = Partial<Schemas['NumberFormat']>
export const numberFormat = z.exactOptional(
  z.strictObject({
    decimals: z.exactOptional(z.int().check(z.gte(0), z.lte(6))),
    grouping: z.exactOptional(z.boolean()),
    style: z.exactOptional(z.enum(['plain', 'percent'])),
    unit: z.exactOptional(
      z
        .string()
        .check(
          z.refine(
            (text) =>
              Array.from(text).length <= 16 &&
              !/[\p{Cc}\p{Cs}\u2028\u2029]/u.test(text),
          ),
        ),
    ),
  }) satisfies z.ZodMiniType<Format>,
)
export const resultKind = z.enum(['number', 'text', 'boolean', 'date'])
const child = {
  id,
  name: fieldName,
  kind: z.enum([
    'text',
    'rich_text',
    'number',
    'select',
    'boolean',
    'multi_select',
    'tags',
    'percentage',
    'date',
    'date_range',
    'url',
    'member',
    'multi_member',
  ]),
  required: z.exactOptional(z.boolean()),
  helpText: z.exactOptional(
    z.string().check(z.refine((text) => Array.from(text).length <= 500)),
  ),
  numberFormat,
}
type Child = Pick<
  Schemas['CompoundFieldChild'],
  'id' | 'name' | 'kind' | 'helpText'
> & {
  required?: boolean
  options?: FieldOption[]
  numberFormat?: Format
}
export function childrenOf(draft: boolean) {
  const options = z.exactOptional(
    z
      .array(draft ? z.looseObject(option) : z.object(option))
      .check(z.maxLength(100)),
  )
  const shape = { ...child, options }
  return z.exactOptional(
    z.array(draft ? z.looseObject(shape) : z.object(shape)).check(
      z.minLength(1),
      z.maxLength(16),
      z.refine(
        (children) =>
          distinct(children.map((one) => one.id)) &&
          children.every(
            (one) =>
              (one.numberFormat === undefined || one.kind === 'number') &&
              (one.kind === 'select' || one.kind === 'multi_select') ===
                (one.options?.length ?? 0) > 0,
          ),
      ),
    ) satisfies z.ZodMiniType<Child[]>,
  )
}

export type FormField = Pick<
  Schemas['Field'],
  'id' | 'name' | 'helpText' | 'kind' | 'required'
> & {
  options?: FieldOption[]
  children?: Child[]
  numberFormat?: Format
  formula?: Pick<Schemas['FieldFormula'], 'resultKind'>
}
export function acceptsFormat(
  value: Pick<FormField, 'kind' | 'formula' | 'numberFormat'>,
) {
  // A projection can withhold formula dependencies and the result kind.
  return (
    value.numberFormat === undefined ||
    value.kind === 'number' ||
    (value.kind === 'formula' &&
      (!value.formula || value.formula.resultKind === 'number'))
  )
}
export const fieldParts = {
  id,
  name: z.string().check(z.minLength(1)),
  helpText: z.exactOptional(z.string()),
  kind: fieldKind,
  required: z.exactOptional(z.boolean()),
  options: z.exactOptional(z.array(z.object(option))),
  children: childrenOf(false),
  numberFormat,
  formula: z.exactOptional(z.object({ resultKind })),
}
export const field = z.object(fieldParts).check(z.refine(acceptsFormat))

export const schemaField = z
  .strictObject({
    ...fieldParts,
    key: id,
    name: fieldName,
    required: z.boolean(),
    helpText: z.exactOptional(
      z.string().check(z.refine((text) => Array.from(text).length <= 500)),
    ),
    helpLinks: z.exactOptional(
      z
        .array(
          z.strictObject({
            label: z.string().check(
              z.minLength(1),
              z.refine((text) => Array.from(text).length <= 100),
            ),
            url: z.string().check(z.minLength(1), z.maxLength(2048)),
          }),
        )
        .check(z.maxLength(8)),
    ),
    compoundLayout: z.exactOptional(z.enum(['list', 'form'])),
  })
  .check(z.refine(acceptsFormat))

// What the requests for items have in common.
export const recordRevision = z.string().check(z.regex(/^[0-9a-f]{64}$/))
export const previewHash = z.string().check(z.regex(/^[0-9a-f]{64}$/))
export const conflicts = { stale_revision: 'diff' } as const
export const schedule = z.strictObject({
  startDate: z.exactOptional(z.iso.date()),
  dueDate: z.exactOptional(z.iso.date()),
  estimateMinutes: z.exactOptional(z.int().check(z.gte(0), z.lte(525_600))),
})
export const changedTitle = z.string().check(z.minLength(1), z.maxLength(200))
export const owners = z.array(id).check(z.maxLength(50))

// The detail form grants only this subset of row capabilities.
export const lifecycleGrants = [
  'archive',
  'unarchive',
  'delete',
  'changeType',
  'terminate',
  'resume',
  'freeze',
  'unfreeze',
] as const
export const lifecycleNote = z.exactOptional(
  z.string().check(z.maxLength(1000)),
)
const stopped = {
  at: moment,
  memberId: z.exactOptional(id),
  note: lifecycleNote,
}
export const recordFields = {
  id: recordId,
  displayCode: z.exactOptional(
    z.string().check(z.regex(/^[A-Z][A-Z0-9]{0,11}-[1-9][0-9]{0,18}$/)),
  ),
  typeId: id,
  status: id,
  values: z.record(id, fieldValue),
  schedule: z.exactOptional(schedule),
  assigneeIds: z.array(id),
  revision: recordRevision,
  sprintId: z.exactOptional(recordId),
  freeze: z.exactOptional(z.object(stopped)),
  termination: z.exactOptional(
    z.object({ ...stopped, reasonId: z.exactOptional(id) }),
  ),
}
export const statusCategory = z.enum(['todo', 'in_progress', 'done'])
export const transition = { from: id, to: id }
export type Workflow = {
  statuses: Pick<
    Schemas['WorkflowStatus'],
    'id' | 'name' | 'category' | 'color'
  >[]
  transitions: Schemas['WorkflowTransition'][]
}
export const workflowStatus = z
  .strictObject({
    id,
    name: fieldName,
    category: statusCategory,
    color: statusColor,
    archiveOnEnter: z.exactOptional(z.boolean()),
  })
  .check(
    z.refine(
      (status) => status.archiveOnEnter !== true || status.category === 'done',
    ),
  )
export const workflow: z.ZodMiniType<Workflow> = z.strictObject({
  initialStatusId: id,
  statuses: z.array(workflowStatus).check(z.minLength(1), z.maxLength(50)),
  transitions: z.array(z.strictObject(transition)).check(z.maxLength(500)),
})
