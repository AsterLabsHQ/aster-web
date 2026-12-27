import { formatCalendarDate, type CalendarDate } from '@aster/ui'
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
  RecordGroupBy,
  RecordLaneBy,
  RecordQuestion,
  RecordSelector,
  RecordSort,
  RecordSortKey,
  RecordType,
} from '../record/api'
import { isEstimate, minutesOf } from '../record/definition'
import { fieldPrefix, task } from '../record/names'
import { sprintField } from '../sprints/choices'
import type { ViewSchedule } from './view-types'

type Field = RecordType['fields'][number]
type Test = Omit<RecordCondition, 'fieldId'>
type Kinds = ReadonlySet<Field['kind']>

// Formula sorts are a different operation from the three keys of the toolbar.
const unordered: Kinds = new Set([
  'formula',
  'tags',
  'rich_text',
  'multi_select',
  'multi_member',
  'attachment',
  'compound',
])
const flipped = { ascending: 'asc', descending: 'desc' } as const

// Every new field kind needs a decision here, including kinds without an editor.
function groupable(kind: Field['kind']): boolean {
  switch (kind) {
    case 'select':
    case 'multi_select':
    case 'member':
    case 'multi_member':
    case 'boolean':
    case 'tags':
      return true
    case 'text':
    case 'rich_text':
    case 'number':
    case 'percentage':
    case 'date':
    case 'date_range':
    case 'url':
    case 'attachment':
    case 'compound':
    case 'formula':
      return false
  }
}

export function groupBy(
  type: RecordType,
  id: string,
): RecordGroupBy | undefined {
  if (id === 'status' || id === 'type') return { property: id }
  if (id === task.owner && type.isTask) return { property: 'assignee' }
  const field = type.fields.find((one) => id === fieldPrefix + one.id)
  return field && groupable(field.kind) ? { fieldId: field.id } : undefined
}

// Lanes need one value for each item, or its people.
export function laneBy(type: RecordType, id: string): RecordLaneBy | undefined {
  const by = groupBy(type, id)
  if (!by) return
  if ('property' in by) {
    const { property } = by
    return property === 'assignee' ? { property } : undefined
  }
  const field = type.fields.find((one) => one.id === by.fieldId)
  const nested =
    field?.options?.some(({ parentId }) => parentId !== undefined) === true
  return field?.kind === 'select' && !nested ? by : undefined
}

export function laneFields(type: RecordType, owner: string) {
  return [
    { id: task.owner, name: owner },
    ...type.fields.map(({ id, name }) => ({ id: fieldPrefix + id, name })),
  ].filter(({ id }) => laneBy(type, id) !== undefined)
}

// The field in the toolbar for a grouping of the server.
export function groupedField(by: RecordGroupBy) {
  if ('fieldId' in by) return fieldPrefix + by.fieldId
  return by.property === 'assignee' ? task.owner : by.property
}

// One bucket narrows the original question, including a saved view and its quick filters.
export function inGroup(
  question: RecordQuestion,
  type: RecordType,
  by: RecordGroupBy,
  value: string | undefined,
): RecordQuestion {
  const field =
    'fieldId' in by
      ? type.fields.find((one) => one.id === by.fieldId)
      : undefined
  if (
    field?.kind === 'boolean' &&
    value !== undefined &&
    value !== 'true' &&
    value !== 'false'
  )
    throw Error('RECORDS_BOOLEAN_KEY')
  const test: Test =
    value === undefined
      ? { operator: 'is_empty' }
      : field?.kind === 'boolean'
        ? { operator: 'eq', value: value === 'true' }
        : field?.kind === 'tags'
          ? { operator: 'contains', value }
          : { operator: 'any_of', value: [value] }
  return {
    ...question,
    filter: intersection([question.filter, { ...by, ...test }]),
  }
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
      return type.isTask ? { property: 'start_date' } : undefined
    case days.end:
      return type.isTask ? { property: 'due_date' } : undefined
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

function selectorOf(type: RecordType, id: string): RecordSelector | undefined {
  if (id === 'title' || id === 'status') return { property: id }
  if (id === 'key') return { property: 'number' }
  if (id === sprintField)
    return type.inSprints === true ? { property: 'sprint' } : undefined
  if (type.isTask) {
    const dates = rangeFields(task.schedule)
    switch (id) {
      case task.owner:
        return { property: 'assignee' }
      case task.estimate:
        return { property: 'estimate_minutes' }
      case dates.start:
        return { property: 'start_date' }
      case dates.end:
        return { property: 'due_date' }
    }
  }
  for (const field of type.fields) {
    const name = fieldPrefix + field.id
    if (field.kind === 'date_range') {
      const dates = rangeFields(name)
      if (id === dates.start) return { fieldId: field.id, part: 'start' }
      if (id === dates.end) return { fieldId: field.id, part: 'end' }
    } else if (
      name === id &&
      field.kind !== 'attachment' &&
      field.kind !== 'compound' &&
      field.kind !== 'tags'
    )
      return { fieldId: field.id }
  }
  return
}

export function canFilter(type: RecordType, id: string) {
  return selectorOf(type, id) !== undefined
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
  field: Field | undefined,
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
      return field?.kind === 'boolean' ||
        field?.formula?.resultKind === 'boolean'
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
  const selector = selectorOf(type, condition.fieldId)
  // The field is gone since the query was saved.
  if (!selector) return []
  const field =
    'fieldId' in selector
      ? type.fields.find(({ id }) => id === selector.fieldId)
      : undefined
  const estimate = field
    ? isEstimate(type, field)
    : condition.fieldId === task.estimate
  return anyOf(
    testsOf(condition, field, estimate).map((test) => ({
      ...selector,
      ...test,
    })),
  )
}

function joined(
  match: ViewFilter['match'],
  filters: RecordFilter[],
): RecordFilter[] {
  if (filters.length < 2) return filters
  return [
    match === 'all'
      ? {
          all: filters.flatMap((filter) =>
            'all' in filter ? filter.all : [filter],
          ),
        }
      : {
          any: filters.flatMap((filter) =>
            'any' in filter ? filter.any : [filter],
          ),
        },
  ]
}

// An OR of ANDs can already have four levels after an "is not" includes empty values.
function fullDepth(filter: RecordFilter) {
  return (
    'any' in filter &&
    filter.any.some(
      (branch) => 'all' in branch && branch.all.some((part) => 'any' in part),
    )
  )
}

function inEachBranch(group: { any: RecordFilter[] }, extra: RecordFilter[]) {
  return {
    any: group.any.map((branch) => ({
      all: [...('all' in branch ? branch.all : [branch]), ...extra],
    })),
  }
}

// An additional filter intersects every selected quick filter. Put simple extra
// predicates inside a full-depth disjunction instead of making a fifth level.
export function intersection(
  filters: (RecordFilter | undefined)[],
): RecordFilter | undefined {
  const [group] = joined(
    'all',
    filters.filter((filter) => filter !== undefined),
  )
  if (!group || !('all' in group)) return group
  const deep = group.all.find(fullDepth)
  if (!deep || !('any' in deep)) return group
  const extra = group.all.filter((item) => item !== deep)
  return extra.every((item) => 'operator' in item)
    ? inEachBranch(deep, extra)
    : group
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

// Settings and transient requests use exactly the same translation.
export function criteriaOf(
  type: RecordType,
  { text, filter, sort }: Pick<ViewQuery, 'text' | 'filter' | 'sort'>,
) {
  return {
    search: text.trim().slice(0, mostText),
    filter: filterOf(filter, type),
    sorts: sort.flatMap((one) => sortOf(one, type)),
  }
}

// Both a new view and a query with the last sort removed follow the shared project order.
export function withManualOrder(sorts: RecordSort[]): RecordSort[] {
  return sorts.length > 0 ? sorts : [{ property: 'manual', direction: 'asc' }]
}

export function toQuestion(
  projectId: string,
  type: RecordType,
  query: Pick<ViewQuery, 'text' | 'filter' | 'sort'>,
): RecordQuestion {
  const criteria = criteriaOf(type, query)
  return {
    projectId,
    typeId: type.id,
    ...criteria,
    sorts: withManualOrder(criteria.sorts),
  }
}

export type CalendarRange = {
  readonly first: CalendarDate
  readonly last: CalendarDate
}

// A single task date counts as a day. An interval can also span the entire calendar.
export function forDays(
  question: RecordQuestion,
  type: RecordType,
  { first, last }: CalendarRange,
  calendar?: ViewSchedule['calendar'],
): RecordQuestion | undefined {
  const fieldId =
    calendar?.startFieldId ?? type.overallSchedule?.dateRangeFieldId
  if (!type.isTask && fieldId === undefined) return
  const startDate = formatCalendarDate(first)
  const endDate = formatCalendarDate(last)
  const within = { operator: 'within', value: { startDate, endDate } } as const
  const starts = { property: 'start_date', ...within } as const
  const ends = { property: 'due_date', ...within } as const
  const before = {
    property: 'start_date',
    operator: 'lte',
    value: endDate,
  } as const
  const after = {
    property: 'due_date',
    operator: 'gte',
    value: startDate,
  } as const
  const filter = question.filter
  const custom: RecordFilter[] | undefined =
    calendar?.endFieldId !== undefined
      ? [
          { fieldId: calendar.startFieldId, operator: 'lte', value: endDate },
          { fieldId: calendar.endFieldId, operator: 'gte', value: startDate },
        ]
      : undefined
  if (filter && 'any' in filter && fullDepth(filter)) {
    const overlap: RecordFilter[] =
      custom ??
      (fieldId !== undefined
        ? [{ fieldId, ...within }]
        : [{ any: [before, ends] }, { any: [after, starts] }])
    return { ...question, filter: inEachBranch(filter, overlap) }
  }
  if (custom) return { ...question, filter: intersection([filter, ...custom]) }
  const dates: RecordFilter =
    fieldId !== undefined
      ? { fieldId, ...within }
      : { any: [starts, ends, { all: [before, after] }] }
  return {
    ...question,
    filter: filter
      ? { all: [...('all' in filter ? filter.all : [filter]), dates] }
      : dates,
  }
}
