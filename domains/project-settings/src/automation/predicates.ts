import type { Field, FieldKindName, Option } from '../api'
import { same } from '../changes'
import { availableOptions, stringsOf } from '../defaults/values'
import { onlyKeys } from './entry'
import { enteredValue } from './field-values'
import type { Condition, Context } from './port'
import { fieldsOf, statusesOf, typesOf, validMembers } from './selectors'

export type Comparison = NonNullable<Condition['operator']>
const presence = ['is_empty', 'is_set'] as const
const equal = ['eq', 'ne'] as const
const lists = ['any_of', 'none_of'] as const
const choice = [...equal, ...lists, ...presence]
const multiple = [...lists, ...presence]
const ordered = [...equal, 'gt', 'lt', ...presence] as const
const text = [...equal, 'contains', ...presence] as const

// A view can nest groups, compare ranges and include the current member.
// A rule has just one flat group with these comparisons.
const comparisons: Readonly<Record<FieldKindName, readonly Comparison[]>> = {
  text,
  rich_text: text,
  url: text,
  number: ordered,
  percentage: ordered,
  date: ordered,
  boolean: [...equal, ...presence],
  select: choice,
  member: choice,
  multi_select: multiple,
  multi_member: multiple,
  tags: multiple,
  date_range: presence,
  compound: presence,
  attachment: presence,
  formula: [],
}

export const comparisonsOf = ({ kind }: Field) => comparisons[kind]
export const operatorOf = ({ operator }: Condition) => operator ?? 'eq'

type Subject = Pick<Condition, 'fieldId' | 'property'>
type Target = { readonly subject: Subject; readonly field: Field }

function property(
  key: NonNullable<Condition['property']>,
  kind: FieldKindName,
  choices: readonly {
    readonly id: string
    readonly name: string
    readonly color?: Option['color']
  }[] = [],
): Target {
  return {
    subject: { property: key },
    field: {
      id: '@' + key,
      key,
      name: '',
      kind,
      options: choices.map(({ id, name, color }) => ({
        id,
        label: name,
        ...(key === 'status' && color && { color }),
      })),
    },
  }
}

export function targets({ definition, trigger }: Context): readonly Target[] {
  const fields = fieldsOf(definition, trigger.typeId)
  return [
    property('status', 'select', statusesOf(definition, trigger.typeId)),
    property('assignee', 'multi_member'),
    property('type', 'select', typesOf(definition)),
    property('due_date', 'date'),
    ...fields.map((field) => ({
      subject: { fieldId: field.id },
      field: field.options
        ? { ...field, options: availableOptions(field, 'compare') }
        : field,
    })),
  ]
}

export function stopTargets(choices: readonly Target[], condition: Condition) {
  const current = targetOf(choices, condition)
  return choices.filter(
    (choice) =>
      choice === current ||
      (choice.subject.fieldId !== undefined &&
        comparisonsOf(choice.field).includes('eq')),
  )
}

export function targetOf(
  choices: readonly Target[],
  { property, fieldId }: Condition,
) {
  return choices.find(
    ({ subject }) =>
      subject.property === property && subject.fieldId === fieldId,
  )
}

export function operandField(field: Field, op: Comparison) {
  if (op === 'is_empty' || op === 'is_set') return undefined
  if (op === 'any_of' || op === 'none_of') {
    if (field.kind === 'select')
      return { ...field, kind: 'multi_select' as const }
    if (field.kind === 'member')
      return { ...field, kind: 'multi_member' as const }
  }
  // The part of a link being searched for need not itself be a link.
  if (op === 'contains' && field.kind === 'url')
    return { ...field, kind: 'text' as const }
  return field
}

export const limitOf = (field: Field) => (field.kind === 'tags' ? 20 : 50)

export function operand(value: unknown): Condition['value'] {
  return typeof value === 'boolean' ||
    typeof value === 'number' ||
    typeof value === 'string'
    ? value
    : stringsOf(value)
}

export function comparisonValue(
  op: Comparison,
  value: NonNullable<Condition['value']>,
) {
  return op === 'eq' && typeof value !== 'object'
    ? { equals: value }
    : { value }
}

function readOperand(
  context: Context,
  field: Field,
  raw: Condition['value'],
): Condition['value'] {
  if (field.kind === 'member' || field.kind === 'multi_member') {
    const ids =
      field.kind === 'member'
        ? typeof raw === 'string'
          ? [raw]
          : undefined
        : stringsOf(raw)
    return validMembers(context, ids) ? raw : undefined
  }
  const value = operand(enteredValue(field, raw, false)?.value)
  if (typeof value === 'string' && Array.from(value).length > 1000)
    return undefined
  const list = stringsOf(value)
  if (list && (!list.length || list.length > limitOf(field))) return undefined
  return value
}

function write(
  context: Context,
  choices: readonly Target[],
  condition: Condition,
): Condition | undefined {
  if (
    !onlyKeys(condition, ['fieldId', 'property', 'operator', 'equals', 'value'])
  )
    return undefined
  const op = operatorOf(condition)
  const target = targetOf(choices, condition)
  if (!target || !comparisonsOf(target.field).includes(op)) return undefined
  const base = {
    ...target.subject,
    ...(condition.operator && { operator: op }),
  }
  const field = operandField(target.field, op)
  const raw = condition.equals ?? condition.value
  if (!field) return raw === undefined ? base : undefined
  if (
    condition.equals !== undefined &&
    (op !== 'eq' || condition.value !== undefined)
  )
    return undefined
  const value = readOperand(context, field, raw)
  if (value === undefined || (op === 'contains' && value === ''))
    return undefined
  if (op !== 'eq') return { ...base, value }
  if (typeof value === 'object') return undefined
  if (condition.value !== undefined && same(value, condition.value))
    return condition
  return { ...base, equals: value }
}

export function writeConditions(
  context: Context,
  conditions: readonly Condition[],
) {
  if (conditions.length > 20) return undefined
  const choices = targets(context)
  const output: Condition[] = []
  for (const condition of conditions) {
    const written = write(context, choices, condition)
    if (!written) return undefined
    output.push(written)
  }
  return output
}

export function canEditConditions(
  context: Context,
  conditions: readonly Condition[],
) {
  const result = writeConditions(context, conditions)
  // A saved operand that only fits after a conversion must not enter the editor.
  return (
    result?.every(({ equals, value }, index) => {
      const before = conditions.at(index)
      return same(equals ?? value, before?.equals ?? before?.value)
    }) ?? false
  )
}
