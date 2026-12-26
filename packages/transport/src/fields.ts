import * as z from 'zod/mini'
import { displayKind, id, type Schemas } from './operations'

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
// A project can choose a color that the client's palette does not have.
export const optionColor = z.exactOptional(displayKind)
// A default of false does not require the server to send the flag.
type Option = Schemas['FieldOption']
export type FieldOption = Pick<Option, 'id' | 'label' | 'parentId'> &
  Partial<Pick<Option, 'disabled'>> & { color?: string }
export const option = {
  id,
  label: z.string(),
  color: optionColor,
  disabled: z.exactOptional(z.boolean()),
  parentId: z.exactOptional(id),
}

export type FormField = Pick<
  Schemas['Field'],
  'id' | 'name' | 'helpText' | 'kind' | 'required'
> & {
  options?: FieldOption[]
  formula?: Pick<Schemas['FieldFormula'], 'resultKind'>
}
export const field = z.object({
  id,
  name: z.string().check(z.minLength(1)),
  helpText: z.exactOptional(z.string()),
  kind: fieldKind,
  required: z.exactOptional(z.boolean()),
  options: z.exactOptional(z.array(z.object(option))),
  formula: z.exactOptional(
    z.object({ resultKind: z.enum(['number', 'text', 'boolean', 'date']) }),
  ),
})
