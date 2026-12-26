import type {
  Condition,
  Definition,
  Field,
  Form,
  FormField,
  ItemType,
} from '../api'
import { fieldsOf } from '../bindings'
import { isComputed } from '../fields/kinds'

export type Need = 'optional' | 'always' | 'condition'

// What another field can do to one besides asking for it: show it, or close it.
export const allRules = ['visibleWhen', 'readOnlyWhen'] as const
export type Rule = (typeof allRules)[number]

// A field of a form. Its `id` is that of the field.
export type Asked = {
  readonly id: string
  readonly need: Need
  readonly condition?: Condition
  readonly rules?: ReadonlyMap<Rule, Condition>
}

const bindingOf = ({ fieldBindings }: ItemType, fieldId: string) =>
  fieldBindings.find((binding) => binding.fieldId === fieldId)

// No item of the type goes without it, so a new one always asks for it.
export const isNeeded = (type: ItemType, fieldId: string) =>
  bindingOf(type, fieldId)?.required === true

// The fields of the type that a person can fill in.
export const askable = (definition: Definition, type: ItemType) =>
  fieldsOf(definition, type).filter((field) => !isComputed(field))

// A field that its type always needs is needed in every form.
export const firstAsked = (type: ItemType, id: string): Asked => ({
  id,
  need: isNeeded(type, id) ? 'always' : 'optional',
})

export const hasNeedChoice = (
  type: ItemType,
  field: Field | undefined,
  fieldId: string,
) => !isNeeded(type, fieldId) && field !== undefined && !isComputed(field)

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

// Fields with fixed values that every item of the types has and everybody can see.
export function openDeciders(
  fields: readonly Field[],
  types: readonly ItemType[],
): readonly Field[] {
  const flags = { yes: '', no: '' }
  return fields.filter(
    (field) =>
      answersOf(field, flags).length > 0 &&
      types.every(({ fieldBindings }) =>
        fieldBindings.some(
          ({ fieldId, readRoleIds = [], readGroupIds = [] }) =>
            fieldId === field.id &&
            readRoleIds.length + readGroupIds.length === 0,
        ),
      ),
  )
}

export function conditionHolds(
  condition: Condition | undefined,
  fields: readonly Field[],
) {
  if (!condition) return false
  const field = fields.find(({ id }) => id === condition.fieldId)
  return (
    field !== undefined &&
    answersOf(field, { yes: '', no: '' }).some(
      ({ equals }) => equals === condition.equals,
    )
  )
}

// The fields that can decide whether another one is required. Whoever fills in the form has
// to see them, so a field that only some people can read does not count.
export function deciders(
  fields: readonly Field[],
  type: ItemType,
  asked: readonly Asked[],
  fieldId: string,
) {
  return openDeciders(
    fields.filter(
      (field) =>
        field.id !== fieldId && asked.some(({ id }) => id === field.id),
    ),
    [type],
  )
}

export function askedOf(
  { fieldId, required, requiredWhen, visibleWhen, readOnlyWhen }: FormField,
  type: ItemType,
): Asked {
  const rules = new Map<Rule, Condition>([
    ...(visibleWhen ? [['visibleWhen', visibleWhen] as const] : []),
    ...(readOnlyWhen ? [['readOnlyWhen', readOnlyWhen] as const] : []),
  ])
  const id = { id: fieldId, ...(rules.size > 0 && { rules }) }
  if (required === true || isNeeded(type, fieldId))
    return { ...id, need: 'always' }
  return requiredWhen
    ? { ...id, need: 'condition', condition: requiredWhen }
    : { ...id, need: 'optional' }
}

export function fieldOf(
  { id, need, condition, rules }: Asked,
  before: Form | undefined,
  type: ItemType,
): FormField {
  const {
    required: _required,
    requiredWhen: _when,
    visibleWhen: _shown,
    readOnlyWhen: _closed,
    ...rest
  } = before?.fields.find(({ fieldId }) => fieldId === id) ?? { fieldId: id }
  const always = need === 'always' || isNeeded(type, id)
  // The server leaves out what does not hold. So does this, and nothing looks changed.
  return {
    ...rest,
    ...(always && { required: true }),
    ...(!always &&
      need === 'condition' &&
      condition && { requiredWhen: condition }),
    ...(rules && Object.fromEntries(rules)),
  }
}

export type AskedProblem = {
  // `need`, `rule`: nobody can meet the condition any more, because the other field is gone.
  // `circle`: fields that show or close each other in turn.
  readonly kind: 'need' | 'rule' | 'circle'
  readonly asked: Asked
}

// Whether somebody comes back to the field by asking which ones decide about it.
function isInCircle(asked: readonly Asked[], start: string) {
  const next = [start]
  const seen = new Set<string>()
  for (const id of next)
    for (const { fieldId } of asked
      .find((one) => one.id === id)
      ?.rules?.values() ?? []) {
      if (fieldId === start) return true
      if (!seen.has(fieldId)) next.push(fieldId)
      seen.add(fieldId)
    }
  return false
}

// The first thing about the conditions of a form that the server would refuse.
export function askedProblem(
  fields: readonly Field[],
  type: ItemType,
  asked: readonly Asked[],
): AskedProblem | undefined {
  for (const one of asked) {
    const { id, need, condition, rules = new Map<Rule, Condition>() } = one
    const others = deciders(fields, type, asked, id)
    if (
      need === 'condition' &&
      !isNeeded(type, id) &&
      !conditionHolds(condition, others)
    )
      return { kind: 'need', asked: one }
    if ([...rules.values()].some((rule) => !conditionHolds(rule, others)))
      return { kind: 'rule', asked: one }
    if (isInCircle(asked, id)) return { kind: 'circle', asked: one }
  }
  return
}
