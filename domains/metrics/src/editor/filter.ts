import { formatCalendarDate } from '@aster/ui'
import type { FilterCondition, ViewFilter } from '@aster/view-query'
import type { MetricFilter } from '../data/api'
import { plotDecimal } from '../decimals'
import type { MetricField } from './names'

function combine(
  match: ViewFilter['match'],
  parts: (MetricFilter | undefined)[],
): MetricFilter | undefined {
  const all = parts.filter((part) => part !== undefined)
  if (parts.length !== all.length) return undefined
  if (all.length < 2) return all[0]
  return match === 'all' ? { all } : { any: all }
}

// The list includes empty rows in a negative comparison. Panorama excludes them.
function negative(fieldId: string, test: MetricFilter): MetricFilter {
  return { any: [{ fieldId, operator: 'is_empty' }, test] }
}

function numeric(text: string) {
  const digits = text.replace(/^[+-]/, '')
  const sign = text.startsWith('-') ? '-' : ''
  return (
    plotDecimal(sign + (digits.startsWith('.') ? '0' : '') + digits) ??
    undefined
  )
}

function criterion(
  row: FilterCondition,
  fields: readonly MetricField[],
): MetricFilter | undefined {
  const { fieldId, operator } = row
  const field = fields.find((item) => item.id === fieldId)
  if (!field) return
  if (operator === 'empty' || operator === 'notEmpty')
    return { fieldId, operator: operator === 'empty' ? 'is_empty' : 'is_set' }
  if ('text' in row && field.kind === 'text') {
    if (operator === 'isNot')
      return negative(fieldId, { fieldId, operator: 'ne', value: row.text })
    if (operator === 'is' || operator === 'contains')
      return {
        fieldId,
        operator: operator === 'is' ? 'eq' : operator,
        value: row.text,
      }
  }
  if (
    'number' in row &&
    (field.kind === 'number' || field.kind === 'percentage')
  ) {
    const value = numeric(row.number)
    if (value === undefined) return
    const test: MetricFilter = { fieldId, operator: row.operator, value }
    return operator === 'ne' ? negative(fieldId, test) : test
  }
  if ('values' in row && operator !== 'allOf') {
    const exclude = operator === 'noneOf'
    const tests = row.values.map((one): MetricFilter | undefined => {
      if (one.kind !== 'id') return
      const value =
        field.kind === 'boolean'
          ? one.id === 'true'
            ? true
            : one.id === 'false'
              ? false
              : undefined
          : field.options?.find((option) => option.id === one.id)?.label
      if (value !== undefined)
        return { fieldId, operator: exclude ? 'ne' : 'eq', value }
      return
    })
    const test = combine(exclude ? 'all' : 'any', tests)
    return test && exclude ? negative(fieldId, test) : test
  }
  if (field.kind === 'date') {
    if ('day' in row && row.day.kind === 'date')
      return {
        fieldId,
        operator:
          operator === 'on' ? 'eq' : operator === 'before' ? 'lt' : 'gt',
        value: formatCalendarDate(row.day.date),
      }
    if ('start' in row)
      return {
        all: [
          { fieldId, operator: 'gte', value: formatCalendarDate(row.start) },
          { fieldId, operator: 'lte', value: formatCalendarDate(row.end) },
        ],
      }
  }
  return
}

function fitsLimit(filter: MetricFilter) {
  let count = 0
  const stack = [{ node: filter, depth: 1 }]
  while (stack.length > 0) {
    const current = stack.pop()
    if (!current) break
    count += 1
    if (count > 64 || current.depth > 4) return false
    const { node, depth } = current
    const children = 'all' in node ? node.all : 'any' in node ? node.any : []
    stack.push(...children.map((child) => ({ node: child, depth: depth + 1 })))
  }
  return true
}

export function filterInput(
  filter: ViewFilter,
  fields: readonly MetricField[],
): MetricFilter | 'unsupported' | 'limit' | undefined {
  if (!filter.items.length) return undefined
  const result = combine(
    filter.match,
    filter.items.map((item) =>
      'conditions' in item
        ? combine(
            item.match,
            item.conditions.map((row) => criterion(row, fields)),
          )
        : criterion(item, fields),
    ),
  )
  if (!result) return 'unsupported'
  return fitsLimit(result) ? result : 'limit'
}
