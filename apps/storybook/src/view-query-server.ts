import { compareDates, dayOfWeek, diffDays, type CalendarDate } from '@aster/ui'
import type {
  FilterCondition,
  FilterPeriod,
  ViewQuery,
} from '@aster/view-query'

export type WorkItem = {
  readonly id: string
  readonly key: string
  readonly title: string
  readonly status: readonly string[]
  readonly owner: readonly string[]
  readonly due?: CalendarDate | undefined
  readonly estimate?: string | undefined
  readonly labels: readonly string[]
}

type Context = {
  readonly today: CalendarDate
  readonly weekStartsOn: 0 | 1
  readonly me: string
}

function within(
  date: CalendarDate,
  period: FilterPeriod,
  { today, weekStartsOn }: Context,
) {
  const delta = diffDays(today, date)
  if (period.kind !== 'calendar') {
    const distance = period.kind === 'last' ? -delta : delta
    return distance >= 0 && distance < period.days
  }
  if (period.unit === 'month')
    return (
      (date.year - today.year) * 12 + date.month - today.month === period.offset
    )
  const elapsed = (dayOfWeek(today) - weekStartsOn + 7) % 7
  return Math.floor((delta + elapsed) / 7) === period.offset
}

function compareDecimals(a: string, b: string) {
  const [ai, af = ''] = a.split('.')
  const [bi, bf = ''] = b.split('.')
  const precision = Math.max(af.length, bf.length)
  return (
    BigInt((ai ?? '') + af.padEnd(precision, '0')) -
    BigInt((bi ?? '') + bf.padEnd(precision, '0'))
  )
}

function cell(row: WorkItem, field: string) {
  switch (field) {
    case 'key':
      return row.key
    case 'title':
      return row.title
    case 'status':
      return row.status
    case 'owner':
      return row.owner
    case 'due':
      return row.due
    case 'estimate':
      return row.estimate
    case 'labels':
      return row.labels
  }
}

function matches(row: WorkItem, condition: FilterCondition, context: Context) {
  const value = cell(row, condition.fieldId)
  const empty =
    value === undefined ||
    ((typeof value === 'string' || 'length' in value) && value.length === 0)
  const op = condition.operator
  if (op === 'empty') return empty
  if (op === 'notEmpty') return !empty
  if (empty)
    return (
      op === 'notContains' || op === 'isNot' || op === 'ne' || op === 'noneOf'
    )
  if ('text' in condition) {
    if (typeof value !== 'string') return false
    const needle = condition.text.toLowerCase()
    const target = value.toLowerCase()
    switch (condition.operator) {
      case 'is':
        return target === needle
      case 'isNot':
        return target !== needle
      case 'contains':
        return target.includes(needle)
      case 'notContains':
        return !target.includes(needle)
    }
  }
  if ('number' in condition) {
    if (typeof value !== 'string') return false
    const delta = compareDecimals(value, condition.number)
    switch (condition.operator) {
      case 'eq':
        return delta === 0n
      case 'ne':
        return delta !== 0n
      case 'lt':
        return delta < 0n
      case 'lte':
        return delta <= 0n
      case 'gt':
        return delta > 0n
      case 'gte':
        return delta >= 0n
    }
  }
  if ('values' in condition) {
    if (typeof value === 'string' || !('includes' in value)) return false
    const ids = condition.values.map((v) =>
      v.kind === 'me' ? context.me : v.id,
    )
    const has = (id: string) => value.includes(id)
    switch (condition.operator) {
      case 'anyOf':
        return ids.some(has)
      case 'noneOf':
        return !ids.some(has)
      case 'allOf':
        return ids.every(has)
    }
  }
  if (typeof value === 'string' || !('day' in value)) return false
  if ('day' in condition) {
    const day =
      condition.day.kind === 'today' ? context.today : condition.day.date
    const delta = compareDates(value, day)
    switch (condition.operator) {
      case 'on':
        return delta === 0
      case 'before':
        return delta < 0
      case 'after':
        return delta > 0
    }
  }
  if ('start' in condition)
    return (
      compareDates(value, condition.start) >= 0 &&
      compareDates(value, condition.end) <= 0
    )
  return 'period' in condition && within(value, condition.period, context)
}

export function evaluate(
  rows: readonly WorkItem[],
  { filter, text }: Pick<ViewQuery, 'filter' | 'text'>,
  context: Context,
) {
  const needle = text.toLowerCase()
  return rows.filter((row) => {
    if (
      !row.title.toLowerCase().includes(needle) &&
      !row.key.toLowerCase().includes(needle)
    )
      return false
    const test = (condition: FilterCondition) =>
      matches(row, condition, context)
    const combine = (item: (typeof filter.items)[number]) => {
      if (!('conditions' in item)) return test(item)
      return item.match === 'all'
        ? item.conditions.every(test)
        : item.conditions.some(test)
    }
    return (
      filter.items.length === 0 ||
      (filter.match === 'all'
        ? filter.items.every(combine)
        : filter.items.some(combine))
    )
  })
}

function afterPause(deliver: () => void) {
  const timer = setTimeout(deliver, 400)
  return () => {
    clearTimeout(timer)
  }
}

export function requestRows(
  rows: readonly WorkItem[],
  query: ViewQuery,
  context: Context,
  receive: (result: readonly WorkItem[]) => void,
) {
  return afterPause(() => {
    receive(evaluate(rows, query, context))
  })
}
