import * as z from 'zod/mini'
import { scalar } from './fields'
import { id, type Schemas } from './operations'

// The same criteria describe a saved view, its quick filters and a page of items.
const dateOffset = z.int().check(z.gte(-999), z.lte(999))
const predicate = {
  operator: z.enum([
    'eq',
    'ne',
    'lt',
    'lte',
    'gt',
    'gte',
    'contains',
    'is_empty',
    'is_set',
    'any_of',
    'none_of',
    'all_of',
    'not_contains',
    'within',
  ]),
  value: z.exactOptional(scalar),
  includeCurrentMember: z.exactOptional(z.literal(true)),
  relativeDate: z.exactOptional(
    z
      .strictObject({
        unit: z.enum(['day', 'week', 'month']),
        from: dateOffset,
        to: dateOffset,
      })
      .check(z.refine(({ from, to }) => from <= to)),
  ),
}
const choices = new Set(['status', 'type', 'state', 'sprint'])
const dates = new Set(['start_date', 'due_date', 'created_at', 'updated_at'])
function validOperand({
  operator,
  property,
  part,
  value,
  includeCurrentMember,
  relativeDate,
}: Schemas['RecordQueryFilter']) {
  if (operator === 'is_empty' || operator === 'is_set')
    return (
      property !== 'state' &&
      value === undefined &&
      includeCurrentMember === undefined &&
      relativeDate === undefined
    )
  if (
    operator === 'any_of' ||
    operator === 'none_of' ||
    operator === 'all_of'
  ) {
    if (part !== undefined || relativeDate !== undefined) return false
    if (property !== undefined && property !== 'assignee')
      return (
        choices.has(property) &&
        operator !== 'all_of' &&
        includeCurrentMember === undefined &&
        Array.isArray(value)
      )
    return value === undefined
      ? includeCurrentMember === true
      : Array.isArray(value)
  }
  if (
    includeCurrentMember !== undefined ||
    property === 'state' ||
    property === 'sprint'
  )
    return false
  if (property === 'assignee' && (operator === 'eq' || operator === 'ne'))
    return false
  if (
    (relativeDate !== undefined || operator === 'within') &&
    property !== undefined &&
    !dates.has(property)
  )
    return false
  if (relativeDate !== undefined)
    return (
      value === undefined &&
      (operator === 'lt' ||
        operator === 'lte' ||
        operator === 'gt' ||
        operator === 'gte' ||
        operator === 'within')
    )
  if (operator === 'within')
    return typeof value === 'object' && !Array.isArray(value)
  if (operator === 'contains' || operator === 'not_contains')
    return typeof value === 'string'
  return value !== undefined
}
const leaf = z
  .union([
    z.strictObject({
      fieldId: id,
      part: z.exactOptional(z.enum(['start', 'end'])),
      ...predicate,
    }),
    z.strictObject({
      property: z.enum([
        'title',
        'number',
        'type',
        'status',
        'assignee',
        'created_at',
        'updated_at',
        'start_date',
        'due_date',
        'estimate_minutes',
        'state',
        'sprint',
      ]),
      ...predicate,
    }),
  ])
  .check(z.refine(validOperand))

export type Conditions<Leaf> =
  { all: Conditions<Leaf>[] } | { any: Conditions<Leaf>[] } | Leaf
export type Filter = Conditions<z.output<typeof leaf>>

// Lists, charts and views over several projects compare different things, with one tree and
// the same limits.
export function groupedFilter<Leaf extends { operator?: string }>(
  predicate: z.ZodMiniType<Leaf>,
) {
  function filterAt(level: number): z.ZodMiniType<Conditions<Leaf>> {
    if (level === 4) return predicate
    const children = z
      .array(filterAt(level + 1))
      .check(z.minLength(1), z.maxLength(64))
    return z.union([
      z.strictObject({ all: children }),
      z.strictObject({ any: children }),
      predicate,
    ])
  }
  function nodes(filter: Conditions<Leaf>): number {
    const children =
      'all' in filter ? filter.all : 'any' in filter ? filter.any : []
    return children.reduce((total, item) => total + nodes(item), 1)
  }
  return filterAt(1).check(z.refine((filter) => nodes(filter) <= 64))
}
export const recordFilter = groupedFilter(leaf)
const direction = z.enum(['asc', 'desc'])

export const formulaSort = z.strictObject({ fieldId: id, direction })
export const fieldOrder = z
  .array(
    z.union([
      formulaSort,
      z.strictObject({
        property: z.enum([
          'title',
          'number',
          'status',
          'created_at',
          'updated_at',
          'start_date',
          'due_date',
          'manual',
        ]),
        direction,
      }),
    ]),
  )
  .check(z.maxLength(3))

export const fieldSorts = fieldOrder.check(z.minLength(1))
