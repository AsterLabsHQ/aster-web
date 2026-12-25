import { formatCalendarDate } from '@aster/ui'
import type {
  FilterCondition,
  FilterDay,
  FilterPeriod,
  FilterValue,
  ViewFilter,
  ViewQuery,
  ViewSort,
} from '@aster/view-query'
import { rangeFields } from '../fields/dates'
import { mostText } from '../people/api'
import type {
  RecordCondition,
  RecordFilter,
  RecordQuestion,
  RecordSortKey,
  RecordType,
} from '../record/api'
import { fieldPrefix, isEstimate, minutesOf, task } from '../record/definition'

type Field = RecordType['fields'][number]
type Test = Omit<RecordCondition, 'fieldId'>
type Kinds = ReadonlySet<Field['kind']>

// The kinds that the server cannot put in order, and those that it cannot look for.
const unordered: Kinds = new Set([
  'formula',
  'tags',
  'rich_text',
  'multi_select',
  'multi_member',
  'attachment',
  'compound',
])
const unsearched: Kinds = new Set([
  'formula',
  'date_range',
  'attachment',
  'compound',
])

const flipped = { ascending: 'asc', descending: 'desc' } as const

function fieldOf({ fields }: RecordType, id: string) {
  return fields.find((field) => fieldPrefix + field.id === id)
}

// What the server can put the items in order by.
export function sortKey(
  type: RecordType,
  id: string,
): RecordSortKey | undefined {
  const days = rangeFields(task.schedule)
  switch (id) {
    case 'title':
    case 'status':
      return { property: id }
    case 'key':
      return { property: 'number' }
    case days.start:
      return { property: 'start_date' }
    case days.end:
      return { property: 'due_date' }
  }
  // A range goes by its start, and by its end when two begin on one day.
  const field = type.fields.find(
    ({ id: one, kind }) =>
      id ===
      (kind === 'date_range'
        ? rangeFields(fieldPrefix + one).start
        : fieldPrefix + one),
  )
  if (!field) return undefined
  return unordered.has(field.kind) ? undefined : { fieldId: field.id }
}

// What the server can look for.
export function canFilter(type: RecordType, id: string) {
  const field = fieldOf(type, id)
  return field !== undefined && !unsearched.has(field.kind)
}

function relative(period: FilterPeriod): Test {
  if (period.kind === 'calendar') {
    const { unit, offset } = period
    return {
      operator: 'within',
      relativeDate: { unit, from: offset, to: offset },
    }
  }
  const further = period.days - 1
  return {
    operator: 'within',
    relativeDate:
      period.kind === 'last'
        ? { unit: 'day', from: -further, to: 0 }
        : { unit: 'day', from: 0, to: further },
  }
}

const todayOnly = { unit: 'day', from: 0, to: 0 } as const
function dayTest(operator: 'on' | 'before' | 'after', day: FilterDay): Test {
  const side = { on: 'eq', before: 'lt', after: 'gt' } as const
  if (day.kind === 'date')
    return { operator: side[operator], value: formatCalendarDate(day.date) }
  return {
    operator: operator === 'on' ? 'within' : side[operator],
    relativeDate: todayOnly,
  }
}

const empty: Test = { operator: 'is_empty' }

// A yes or no has no lists.
function flagTests(
  operator: 'anyOf' | 'noneOf' | 'allOf',
  values: readonly FilterValue[],
): readonly Test[] {
  const named = new Set(
    values.map((one) => one.kind === 'id' && one.id === 'on'),
  )
  const wanted = [true, false].filter(
    (on) => named.has(on) === (operator !== 'noneOf'),
  )
  return [
    ...wanted.map((on): Test => ({ operator: 'eq', value: on })),
    ...(operator === 'noneOf' ? [empty] : []),
  ]
}

function listTest(
  operator: 'anyOf' | 'noneOf' | 'allOf',
  values: readonly FilterValue[],
): Test {
  const ids = values.flatMap((one) => (one.kind === 'id' ? [one.id] : []))
  return {
    operator: (
      { anyOf: 'any_of', noneOf: 'none_of', allOf: 'all_of' } as const
    )[operator],
    ...(ids.length > 0 && { value: ids }),
    ...(ids.length < values.length && { includeCurrentMember: true }),
  }
}

// One of these has to hold. An item without a value differs from every value.
function testsOf(
  condition: FilterCondition,
  field: Field,
  estimate: boolean,
): readonly Test[] {
  switch (condition.operator) {
    case 'empty':
      return [empty]
    case 'notEmpty':
      return [{ operator: 'is_set' }]
    case 'contains':
      return [{ operator: 'contains', value: condition.text }]
    case 'notContains':
      return [{ operator: 'not_contains', value: condition.text }]
    case 'is':
      return [{ operator: 'eq', value: condition.text }]
    case 'isNot':
      return [{ operator: 'ne', value: condition.text }, empty]
    case 'eq':
    case 'ne':
    case 'lt':
    case 'lte':
    case 'gt':
    case 'gte': {
      const { operator, number } = condition
      const value = estimate ? minutesOf(number) : Number(number)
      return operator === 'ne'
        ? [{ operator, value }, empty]
        : [{ operator, value }]
    }
    case 'anyOf':
    case 'noneOf':
    case 'allOf':
      return field.kind === 'boolean'
        ? flagTests(condition.operator, condition.values)
        : [listTest(condition.operator, condition.values)]
    case 'on':
    case 'before':
    case 'after':
      return [dayTest(condition.operator, condition.day)]
    case 'between':
      return [
        {
          operator: 'within',
          value: {
            startDate: formatCalendarDate(condition.start),
            endDate: formatCalendarDate(condition.end),
          },
        },
      ]
    case 'within':
      return [relative(condition.period)]
  }
}

function anyOf(filters: RecordFilter[]): RecordFilter[] {
  return filters.length > 1 ? [{ any: filters }] : filters
}

function conditionOf(
  condition: FilterCondition,
  type: RecordType,
): RecordFilter[] {
  const field = fieldOf(type, condition.fieldId)
  // The field is gone since the query was saved.
  if (!field) return []
  return anyOf(
    testsOf(condition, field, isEstimate(type, field)).map((test) => ({
      fieldId: field.id,
      ...test,
    })),
  )
}

function joined(
  match: ViewFilter['match'],
  filters: RecordFilter[],
): RecordFilter[] {
  if (filters.length < 2) return filters
  return [match === 'all' ? { all: filters } : { any: filters }]
}

function filterOf({ match, items }: ViewFilter, type: RecordType) {
  const [filter] = joined(
    match,
    items.flatMap((item) =>
      'conditions' in item
        ? joined(
            item.match,
            item.conditions.flatMap((one) => conditionOf(one, type)),
          )
        : conditionOf(item, type),
    ),
  )
  return filter
}

function sortOf({ fieldId, direction }: ViewSort, type: RecordType) {
  const key = sortKey(type, fieldId)
  return key ? [{ ...key, direction: flipped[direction] }] : []
}

// The query of the page in the words of the server.
export function toQuestion(
  projectId: string,
  type: RecordType,
  { text, filter, sort }: Pick<ViewQuery, 'text' | 'filter' | 'sort'>,
): RecordQuestion {
  return {
    projectId,
    typeId: type.id,
    search: text.trim().slice(0, mostText),
    filter: filterOf(filter, type),
    sorts: sort.flatMap((one) => sortOf(one, type)),
  }
}
