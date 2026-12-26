import type {
  Condition,
  Definition,
  Field,
  Form,
  FormField,
  ItemType,
} from '../api'

export type Need = 'optional' | 'always' | 'condition'

// A field of a form. Its `id` is that of the field.
export type Asked = {
  readonly id: string
  readonly need: Need
  readonly condition?: Condition
}

const bindingOf = ({ fieldBindings }: ItemType, fieldId: string) =>
  fieldBindings.find((binding) => binding.fieldId === fieldId)

// No item of the type goes without it, so a new one always asks for it.
export const isNeeded = (type: ItemType, fieldId: string) =>
  bindingOf(type, fieldId)?.required === true

// The fields of the type, in its order.
export function fieldsOf({ fields }: Definition, type: ItemType) {
  const known = new Map(fields.map((field) => [field.id, field]))
  return type.fieldBindings.flatMap(({ fieldId }) => {
    const field = known.get(fieldId)
    return field ? [field] : []
  })
}

// The server computes it, so nobody fills it in.
export const isComputed = ({ kind }: Field) => kind === 'formula'

// The fields of the type that a person can fill in.
export const askable = (definition: Definition, type: ItemType) =>
  fieldsOf(definition, type).filter((field) => !isComputed(field))

// What a condition can compare this field with. Nothing: it cannot name the field.
export function answersOf(
  { kind, options = [] }: Field,
  flags: { readonly yes: string; readonly no: string },
): readonly { readonly equals: Condition['equals']; readonly label: string }[] {
  if (kind === 'boolean')
    return [
      { equals: true, label: flags.yes },
      { equals: false, label: flags.no },
    ]
  if (kind !== 'select') return []
  return options.map(({ id, label }) => ({ equals: id, label }))
}

// The fields that can decide whether another one is required. Whoever fills in the form has
// to see them, so a field that only some people can read does not count.
export function deciders(
  fields: readonly Field[],
  type: ItemType,
  asked: readonly Asked[],
  fieldId: string,
) {
  const flags = { yes: '', no: '' }
  return fields.filter((field) => {
    const { readRoleIds = [], readGroupIds = [] } =
      bindingOf(type, field.id) ?? {}
    return (
      field.id !== fieldId &&
      asked.some(({ id }) => id === field.id) &&
      readRoleIds.length + readGroupIds.length === 0 &&
      answersOf(field, flags).length > 0
    )
  })
}

export function askedOf({ fieldId, required, requiredWhen }: FormField): Asked {
  if (required === true) return { id: fieldId, need: 'always' }
  return requiredWhen
    ? { id: fieldId, need: 'condition', condition: requiredWhen }
    : { id: fieldId, need: 'optional' }
}

export function fieldOf(
  { id, need, condition }: Asked,
  before: Form | undefined,
): FormField {
  const {
    required: _required,
    requiredWhen: _when,
    ...rest
  } = before?.fields.find(({ fieldId }) => fieldId === id) ?? { fieldId: id }
  // The server leaves out what does not hold. So does this, and nothing looks changed.
  return {
    ...rest,
    ...(need === 'always' && { required: true }),
    ...(need === 'condition' && condition && { requiredWhen: condition }),
  }
}

// Fields whose condition nobody can meet any more, because the other field is gone.
export function brokenConditions(
  fields: readonly Field[],
  type: ItemType,
  asked: readonly Asked[],
): readonly Asked[] {
  return asked.filter(({ id, need, condition }) => {
    if (need !== 'condition') return false
    const field = deciders(fields, type, asked, id).find(
      (one) => one.id === condition?.fieldId,
    )
    return (
      !field ||
      !answersOf(field, { yes: '', no: '' }).some(
        ({ equals }) => equals === condition?.equals,
      )
    )
  })
}
