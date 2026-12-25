import * as z from 'zod/mini'
import { id, type Schemas } from './operations'

export const scalar = z.union([
  z.string(),
  z.boolean(),
  z.number(),
  z.array(z.string()),
  z.strictObject({ startDate: z.iso.date(), endDate: z.iso.date() }),
])
export const fieldValue: z.ZodMiniType<Schemas['FieldValue']> = z.union([
  scalar,
  z.array(z.record(id, scalar)),
])
export const changedValues = z.record(id, z.nullable(fieldValue))

export type FormField = Pick<
  Schemas['Field'],
  'id' | 'name' | 'helpText' | 'kind' | 'required' | 'options'
> & {
  formula?: Pick<Schemas['FieldFormula'], 'resultKind'>
}
export const field = z.object({
  id,
  name: z.string().check(z.minLength(1)),
  helpText: z.exactOptional(z.string()),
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
    'attachment',
    'compound',
    'formula',
  ]),
  required: z.exactOptional(z.boolean()),
  options: z.exactOptional(z.array(z.object({ id, label: z.string() }))),
  formula: z.exactOptional(
    z.object({ resultKind: z.enum(['number', 'text', 'boolean', 'date']) }),
  ),
})

// What the requests for items have in common.
export const recordRevision = z.string().check(z.regex(/^[0-9a-f]{64}$/))
export const conflicts = { stale_revision: 'diff' } as const
export const schedule = z.strictObject({
  startDate: z.exactOptional(z.iso.date()),
  dueDate: z.exactOptional(z.iso.date()),
  estimateMinutes: z.exactOptional(z.int().check(z.gte(0), z.lte(525_600))),
})
export const changedTitle = z.string().check(z.minLength(1), z.maxLength(200))
export const owners = z.array(id).check(z.maxLength(50))

export const transition = z.object({ from: id, to: id })
export type Workflow = {
  statuses: Pick<Schemas['WorkflowStatus'], 'id' | 'name' | 'category'>[]
  transitions: Schemas['WorkflowTransition'][]
}
export const workflow: z.ZodMiniType<Workflow> = z.object({
  statuses: z.array(
    z.object({
      id,
      name: z.string().check(z.minLength(1)),
      category: z.enum(['todo', 'in_progress', 'done']),
    }),
  ),
  transitions: z.array(transition),
})
