import { compareDates, parseCalendarDate } from '@aster/ui'
import type {
  FilterCondition,
  FilterGroup,
  FilterValue,
  ViewFilter,
} from '@aster/view-query'
import type { MetricFilter } from '../data/api'
import type { MetricField } from './names'

// The list editor accepts plain decimal input even for values below 1e-6.
const numericInput = new Intl.NumberFormat('en', {
  useGrouping: false,
  maximumSignificantDigits: 21,
})

type Leaf = Extract<MetricFilter, { fieldId: string }>

function exactDate(value: unknown) {
  if (typeof value !== 'string') return
  try {
    return parseCalendarDate(value)
  } catch {
    return
  }
}

function option(field: MetricField, value: unknown): FilterValue | undefined {
  if (field.kind === 'boolean' && typeof value === 'boolean')
    return { kind: 'id', id: String(value) }
  const choice = field.options?.find((item) => item.label === value)
  return choice && { kind: 'id', id: choice.id }
}

function simple(
  node: Leaf,
  field: MetricField,
  id: string,
  negative: boolean,
): FilterCondition | undefined {
  const base = { id, fieldId: node.fieldId }
  if (!('value' in node))
    return negative
      ? undefined
      : {
          ...base,
          operator: node.operator === 'is_empty' ? 'empty' : 'notEmpty',
        }
  const { operator } = node
  if ((operator === 'ne') !== negative) return
  const { value } = node
  if (
    field.kind === 'text' &&
    typeof value === 'string' &&
    value !== '' &&
    (operator === 'contains' || operator === 'eq' || negative)
  )
    return {
      ...base,
      operator: negative ? 'isNot' : operator === 'eq' ? 'is' : 'contains',
      text: value,
    }
  if (
    (field.kind === 'number' || field.kind === 'percentage') &&
    typeof value === 'number' &&
    operator !== 'contains'
  )
    return { ...base, operator, number: numericInput.format(value) }
  if (
    field.kind === 'date' &&
    (operator === 'gt' || operator === 'lt' || operator === 'eq')
  ) {
    const date = exactDate(value)
    return (
      date && {
        ...base,
        operator:
          operator === 'lt' ? 'before' : operator === 'gt' ? 'after' : 'on',
        day: { kind: 'date', date },
      }
    )
  }
  if (operator === 'eq' || negative) {
    const valueId = option(field, value)
    if (valueId)
      return {
        ...base,
        operator: negative ? 'noneOf' : 'anyOf',
        values: [valueId],
      }
  }
  return
}

function readCondition(
  input: MetricFilter,
  fields: readonly MetricField[],
  id: string,
): FilterCondition | undefined {
  const [empty, test] =
    'any' in input && input.any.length === 2 ? input.any : []
  const missing =
    empty && 'fieldId' in empty && empty.operator === 'is_empty'
      ? empty.fieldId
      : undefined
  const node = missing !== undefined && test ? test : input
  const parts = 'any' in node ? node.any : 'all' in node ? node.all : [node]
  const [first, second] = parts
  if (!first || !('fieldId' in first)) return
  const { fieldId } = first
  const field = fields.find((item) => item.id === fieldId)
  if (!field || (missing !== undefined && fieldId !== missing)) return
  if ('fieldId' in node) return simple(node, field, id, missing !== undefined)
  if (
    missing === undefined &&
    'all' in node &&
    field.kind === 'date' &&
    parts.length === 2 &&
    first.operator === 'gte' &&
    second &&
    'fieldId' in second &&
    second.fieldId === fieldId &&
    second.operator === 'lte'
  ) {
    const start = exactDate(first.value)
    const end = exactDate(second.value)
    if (start && end && compareDates(start, end) <= 0)
      return { id, fieldId, operator: 'between', start, end }
  }
  if ('all' in node !== (missing !== undefined)) return
  const values: FilterValue[] = []
  for (const part of parts) {
    if (
      !('value' in part) ||
      part.fieldId !== fieldId ||
      part.operator !== (missing !== undefined ? 'ne' : 'eq')
    )
      return
    const value = option(field, part.value)
    if (!value) return
    values.push(value)
  }
  return {
    id,
    fieldId,
    operator: missing !== undefined ? 'noneOf' : 'anyOf',
    values,
  }
}

export function openFilter(
  input: MetricFilter | undefined,
  fields: readonly MetricField[],
): ViewFilter | undefined {
  if (!input) return { match: 'all', items: [] }
  const one = readCondition(input, fields, 'row0')
  if (one) return { match: 'all', items: [one] }
  const items: (FilterCondition | FilterGroup)[] = []
  const parts = 'all' in input ? input.all : 'any' in input ? input.any : []
  for (const [index, node] of parts.entries()) {
    const id = 'row' + String(index)
    const direct = readCondition(node, fields, id)
    if (direct) items.push(direct)
    else {
      const nested = 'all' in node ? node.all : 'any' in node ? node.any : []
      if (!nested.length) return
      const rows = nested.map((part, position) =>
        readCondition(part, fields, id + '-' + String(position)),
      )
      const conditions = rows.filter((row) => row !== undefined)
      if (conditions.length !== rows.length) return
      items.push({ id, match: 'any' in node ? 'any' : 'all', conditions })
    }
  }
  return items.length
    ? { match: 'any' in input ? 'any' : 'all', items }
    : undefined
}
