import * as z from 'zod/mini'
import { id, type Schemas } from './operations'

const scalar = z.union([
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
