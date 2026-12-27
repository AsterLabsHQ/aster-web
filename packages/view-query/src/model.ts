import {
  compareDates,
  isValidDate,
  type Choice,
  type CalendarDate,
  type SearchSignal,
  type WorkCalendar,
  type DateRangeLabels,
} from '@aster/ui'
import type { IconName } from '@aster/ui/icons'
export type { SearchSignal }
export type OptionChoice = Extract<Choice, { kind: 'option' }>
export type PersonChoice = Extract<Choice, { kind: 'person' }>
export type ViewDates = {
  readonly locale: string
  readonly weekStartsOn: 0 | 1
  readonly today: CalendarDate
  readonly calendar: WorkCalendar
  readonly labels: DateRangeLabels
}

export type ViewField = {
  readonly id: string
  readonly label: string
  readonly icon: IconName
  readonly type: ViewFieldType
  readonly filterable: boolean
  readonly sortable: boolean
  readonly groupable: boolean
}

export type ViewFieldType =
  | { readonly kind: 'text' }
  | { readonly kind: 'number'; readonly format?: (value: string) => string }
  | { readonly kind: 'date' }
  | {
      readonly kind: 'options'
      readonly multiple: boolean
      readonly options: readonly OptionChoice[]
    }
  | {
      readonly kind: 'people'
      readonly multiple: boolean
      readonly people: PeopleSource
    }

export type PeopleSource = {
  readonly search: (
    query: string,
    signal: SearchSignal,
  ) => Promise<readonly PersonChoice[]>
  readonly find: (id: string) => PersonChoice | undefined // undefined: not loaded yet
}

export type FilterCondition = {
  readonly id: string
  readonly fieldId: string
} & (
  | { readonly operator: 'empty' | 'notEmpty' }
  | {
      readonly operator: 'contains' | 'notContains' | 'is' | 'isNot'
      readonly text: string
    }
  | {
      readonly operator: 'eq' | 'ne' | 'lt' | 'lte' | 'gt' | 'gte'
      readonly number: string
    }
  | {
      readonly operator: 'anyOf' | 'noneOf' | 'allOf'
      readonly values: readonly FilterValue[]
    }
  | { readonly operator: 'on' | 'before' | 'after'; readonly day: FilterDay }
  | {
      readonly operator: 'between'
      readonly start: CalendarDate
      readonly end: CalendarDate
    }
  | { readonly operator: 'within'; readonly period: FilterPeriod }
)

export type FilterValue =
  { readonly kind: 'id'; readonly id: string } | { readonly kind: 'me' }
export type FilterDay =
  | { readonly kind: 'date'; readonly date: CalendarDate }
  | { readonly kind: 'today' }
export type FilterPeriod =
  | {
      readonly kind: 'calendar'
      readonly unit: 'week' | 'month'
      readonly offset: -1 | 0 | 1
    }
  | { readonly kind: 'last' | 'next'; readonly days: number } // 1 to 999, both include today

export type FilterGroup = {
  readonly id: string
  readonly match: 'all' | 'any'
  readonly conditions: readonly FilterCondition[]
}
export type ViewFilter = {
  readonly match: 'all' | 'any'
  readonly items: readonly (FilterCondition | FilterGroup)[]
}
export type ViewSort = {
  readonly fieldId: string
  readonly direction: 'ascending' | 'descending'
}
export type ViewQuery = {
  readonly text: string
  readonly filter: ViewFilter
  readonly sort: readonly ViewSort[] // up to 3, the first one decides first
  readonly group: readonly string[] // field ids, up to 3 levels
}
export type Operator = FilterCondition['operator']
export type DraftCondition = {
  readonly id: string
  readonly fieldId?: string | undefined
  readonly operator?: Operator | undefined
  readonly text?: string | undefined
  readonly number?: string | undefined
  readonly values?: readonly FilterValue[] | undefined
  readonly day?: FilterDay | undefined
  readonly start?: CalendarDate | undefined
  readonly end?: CalendarDate | undefined
  readonly period?: FilterPeriod | undefined
}
export type DraftGroup = {
  readonly id: string
  readonly match: ViewFilter['match']
  readonly conditions: readonly DraftCondition[]
}
export type DraftFilter = {
  readonly match: ViewFilter['match']
  readonly items: readonly (DraftCondition | DraftGroup)[]
}

const families = {
  text: ['contains', 'notContains', 'is', 'isNot'],
  number: ['eq', 'ne', 'lt', 'lte', 'gt', 'gte'],
  day: ['on', 'before', 'after'],
  values: ['anyOf', 'noneOf', 'allOf'],
} as const satisfies Record<string, readonly Operator[]>
export function operators({ type }: ViewField): readonly Operator[] {
  const empty = ['empty', 'notEmpty'] as const
  switch (type.kind) {
    case 'date':
      return [...families.day, 'between', 'within', ...empty]
    case 'text':
    case 'number':
      return [...families[type.kind], ...empty]
    case 'options':
    case 'people':
      return [...families.values.slice(0, type.multiple ? 3 : 2), ...empty]
  }
}
export function changeOperator(
  row: DraftCondition,
  operator: Operator,
): DraftCondition {
  const next = { id: row.id, fieldId: row.fieldId, operator }
  if (row.operator === operator) return row
  function compatible(ops: readonly Operator[]) {
    return (
      ops.includes(operator) &&
      row.operator !== undefined &&
      ops.includes(row.operator)
    )
  }
  if (compatible(families.text)) return { ...next, text: row.text }
  if (compatible(families.number)) return { ...next, number: row.number }
  if (compatible(families.day)) return { ...next, day: row.day }
  if (compatible(families.values)) return { ...next, values: row.values }
  return next
}
export function changeField(
  row: DraftCondition,
  previous: ViewField | undefined,
  field: ViewField,
): DraftCondition {
  if (row.fieldId === field.id) return row
  const kind = field.type.kind
  return previous?.type.kind === kind && kind !== 'options' && kind !== 'people'
    ? { ...row, fieldId: field.id }
    : { id: row.id, fieldId: field.id, operator: operators(field)[0] }
}

export function isUnknown(row: DraftCondition, field: ViewField | undefined) {
  if (row.fieldId === undefined) return false
  if (!field) return true
  const { type } = field
  if (row.operator && !operators(field).includes(row.operator)) return true
  return (
    type.kind === 'options' &&
    row.values?.some(
      (value) =>
        value.kind === 'me' ||
        !type.options.some((option) => option.id === value.id),
    ) === true
  )
}

export function isDecimal(value: string) {
  return /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(value)
}

function complete(row: DraftCondition): FilterCondition | undefined {
  const {
    id,
    fieldId,
    operator,
    text,
    number,
    values,
    day,
    start,
    end,
    period,
  } = row
  if (fieldId === undefined || fieldId === '' || operator === undefined) return
  const base = { id, fieldId }
  switch (operator) {
    case 'empty':
    case 'notEmpty':
      return { ...base, operator }
    case 'is':
    case 'isNot':
    case 'contains':
    case 'notContains':
      if (text !== undefined && text !== '') return { ...base, operator, text }
      break
    case 'eq':
    case 'ne':
    case 'lt':
    case 'lte':
    case 'gt':
    case 'gte':
      if (number !== undefined && isDecimal(number))
        return { ...base, operator, number }
      break
    case 'anyOf':
    case 'allOf':
    case 'noneOf':
      if (
        values !== undefined &&
        values.length > 0 &&
        values.every((v) => v.kind === 'me' || v.id.length > 0)
      )
        return { ...base, operator, values }
      break
    case 'on':
    case 'before':
    case 'after':
      if (day && (day.kind === 'today' || isValidDate(day.date)))
        return { ...base, operator, day }
      break
    case 'between':
      if (
        start &&
        end &&
        isValidDate(start) &&
        isValidDate(end) &&
        compareDates(start, end) <= 0
      )
        return { ...base, operator, start, end }
      break
    case 'within':
      if (
        period &&
        (period.kind === 'calendar' ||
          (Number.isInteger(period.days) &&
            period.days >= 1 &&
            period.days <= 999))
      )
        return { ...base, operator, period }
  }
  return
}
export function isComplete(row: DraftCondition) {
  return complete(row) !== undefined
}
export function toFilter(draft: DraftFilter): ViewFilter {
  const items: (FilterCondition | FilterGroup)[] = []
  for (const item of draft.items) {
    if ('conditions' in item) {
      const conditions = item.conditions
        .map(complete)
        .filter((c) => c !== undefined)
      if (conditions.length)
        items.push({ id: item.id, match: item.match, conditions })
    } else {
      const condition = complete(item)
      if (condition) items.push(condition)
    }
  }
  return { match: draft.match, items }
}
export function countConditions(draft: DraftFilter) {
  return draft.items.reduce(
    (n, item) => n + ('conditions' in item ? item.conditions.length : 1),
    0,
  )
}
export function remainingConditions(draft: DraftFilter, limit: number) {
  const groups = draft.items.filter((item) => 'conditions' in item).length
  return Math.max(0, limit - countConditions(draft) - groups)
}

export function addCondition(
  draft: DraftFilter,
  row: DraftCondition,
  groupId?: string,
): DraftFilter {
  return {
    ...draft,
    items:
      groupId === undefined
        ? [...draft.items, row]
        : draft.items.map((item) =>
            'conditions' in item && item.id === groupId
              ? { ...item, conditions: [...item.conditions, row] }
              : item,
          ),
  }
}
export function removeItem(draft: DraftFilter, id: string): DraftFilter {
  return {
    ...draft,
    items: draft.items
      .filter((item) => item.id !== id)
      .map((item) =>
        'conditions' in item
          ? { ...item, conditions: item.conditions.filter((c) => c.id !== id) }
          : item,
      ),
  }
}
export function replaceCondition(
  draft: DraftFilter,
  row: DraftCondition,
): DraftFilter {
  const replace = (item: DraftCondition) => (item.id === row.id ? row : item)
  return {
    ...draft,
    items: draft.items.map((item) =>
      'conditions' in item
        ? { ...item, conditions: item.conditions.map(replace) }
        : replace(item),
    ),
  }
}

export function filterKey(filter: ViewFilter): string {
  return JSON.stringify(filter, (_, value: unknown) => {
    if (value === null || typeof value !== 'object' || Array.isArray(value))
      return value
    return Object.fromEntries(
      Object.entries(value).sort(([a], [b]) => a.localeCompare(b)),
    )
  })
}
