import type {
  Condition,
  Definition,
  Field,
  Form,
  FormField,
  ItemType,
} from '../api'
import { keyOf } from '../new-key'
import { createFormOf } from './edit'

export type Need = 'optional' | 'always' | 'condition'

// A field that a new item asks for. Its `id` is that of the field.
export type Asked = {
  readonly id: string
  readonly need: Need
  readonly condition?: Condition
}

// What a person enters about the form for a new item.
export type NewItemValues = {
  // The type has a form of its own. Otherwise a new item shows every field.
  readonly own: boolean
  readonly asked: readonly Asked[]
  readonly roleIds: readonly string[]
}

const bindingOf = ({ fieldBindings }: ItemType, fieldId: string) =>
  fieldBindings.find((binding) => binding.fieldId === fieldId)

// No item of the type goes without it, so a new one always asks for it.
export const isNeeded = (type: ItemType, fieldId: string) =>
  bindingOf(type, fieldId)?.required === true

// The fields of the type that a person can fill in. The server computes formulas.
export function askable({ fields }: Definition, type: ItemType) {
  const known = new Map(fields.map((field) => [field.id, field]))
  return type.fieldBindings.flatMap(({ fieldId }) => {
    const field = known.get(fieldId)
    return field && field.kind !== 'formula' ? [field] : []
  })
}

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

function askedOf({ fieldId, required, requiredWhen }: FormField): Asked {
  if (required === true) return { id: fieldId, need: 'always' }
  return requiredWhen
    ? { id: fieldId, need: 'condition', condition: requiredWhen }
    : { id: fieldId, need: 'optional' }
}

export function valuesOf(
  definition: Definition,
  type: ItemType,
): NewItemValues {
  const form = createFormOf(definition, type)
  return {
    own: form !== undefined,
    // Whoever starts a form of its own starts with what a new item shows now.
    asked: form
      ? form.fields.map(askedOf)
      : askable(definition, type).map(({ id }) => ({ id, need: 'optional' })),
    roleIds: form?.requiredRoleIds ?? [],
  }
}

function fieldOf(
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

// The form as it goes into the configuration. What this dialog does not know stays.
export function formOf(
  { own, asked, roleIds }: NewItemValues,
  definition: Definition,
  type: ItemType,
  newId: () => string,
): Form | undefined {
  if (!own) return undefined
  const before = createFormOf(definition, type)
  const id = before?.id ?? newId()
  const { requiredRoleIds: _roles, ...rest } = before ?? {
    id,
    key: keyOf('form', id),
    name: type.name,
    typeId: type.id,
    context: 'create',
  }
  return {
    ...rest,
    fields: asked.map((one) => fieldOf(one, before)),
    ...(roleIds.length > 0 && { requiredRoleIds: roleIds }),
  }
}

// Fields whose condition nobody can meet any more, because the other field is gone.
export function brokenConditions(
  fields: readonly Field[],
  type: ItemType,
  { own, asked }: NewItemValues,
): readonly Asked[] {
  if (!own) return []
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
