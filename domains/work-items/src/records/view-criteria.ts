import { compareDates, parseCalendarDate } from '@aster/ui'
import type {
  FilterCondition,
  FilterGroup,
  FilterValue,
  ViewFilter,
  ViewSort,
} from '@aster/view-query'
import { rangeFields } from '../fields/dates'
import { hoursOf } from '../fields/numbers'
import type {
  RecordCondition,
  RecordFilter,
  RecordSelector,
  RecordSort,
  RecordType,
} from '../record/api'
import { decimalText, describeField, minutesOf } from '../record/definition'
import { task } from '../record/names'
import { sprintField } from '../sprints/choices'
import type { WorkItemFieldType } from '../types'
import { canFilter, sortKey } from './question'
import type { SavedView } from './view-types'

// The way back of question.ts: from the words of the server to the rows of the panel.
// Whatever the panel cannot show exactly answers undefined, and nothing is guessed.

type Field = { id: string; type: WorkItemFieldType }
const title: Field = { id: 'title', type: { kind: 'text', format: 'line' } }
const number: Field = { id: 'key', type: { kind: 'number' } }
const status: Field = {
  id: 'status',
  type: { kind: 'options', multiple: false, options: [] },
}
const sprint: Field = {
  id: sprintField,
  type: { kind: 'options', multiple: false, options: [] },
}
const dates = rangeFields(task.schedule)

// Ask the existing field description for the kind, including formulas and estimates.
function fieldOf(
  type: RecordType,
  key: RecordSelector | RecordSort,
): Field | undefined {
  if ('fieldId' in key) {
    const field = type.fields.find(({ id }) => id === key.fieldId)
    if (!field) return
    const shown = describeField(field, type, { values: {} })?.shown
    if (!shown) return
    const part = 'part' in key ? key.part : undefined
    if (shown.type.kind !== 'dateRange')
      return part === undefined && canFilter(type, shown.id) ? shown : undefined
    const end = 'direction' in key ? 'start' : part
    if (end === undefined) return
    const range = rangeFields(shown.id)
    return {
      id: end === 'start' ? range.start : range.end,
      type: { kind: 'date' },
    }
  }
  switch (key.property) {
    case 'title':
      return title
    case 'number':
      return number
    case 'status':
      return status
    case 'assignee':
      return type.isTask
        ? { id: task.owner, type: { kind: 'person', multiple: true } }
        : undefined
    case 'estimate_minutes':
      return type.isTask
        ? { id: task.estimate, type: { kind: 'number', unit: 'hours' } }
        : undefined
    case 'start_date':
    case 'due_date':
      return type.isTask
        ? {
            id: key.property === 'start_date' ? dates.start : dates.end,
            type: { kind: 'date' },
          }
        : undefined
    case 'sprint':
      return type.inSprints === true ? sprint : undefined
    case 'type':
    case 'state':
    case 'created_at':
    case 'updated_at':
    case 'manual':
      return
  }
}

type Identity = Pick<FilterCondition, 'id' | 'fieldId'>

function dayCondition(
  row: Identity,
  { operator, relativeDate, value }: RecordCondition,
): FilterCondition | undefined {
  if (relativeDate) {
    const { unit, from, to } = relativeDate
    if (unit === 'day' && from === 0 && to === 0) {
      if (operator === 'within' || operator === 'lt' || operator === 'gt')
        return {
          ...row,
          operator:
            operator === 'within'
              ? 'on'
              : operator === 'lt'
                ? 'before'
                : 'after',
          day: { kind: 'today' },
        }
    } else if (operator === 'within') {
      if (
        unit !== 'day' &&
        from === to &&
        (from === -1 || from === 0 || from === 1)
      )
        return {
          ...row,
          operator,
          period: { kind: 'calendar', unit, offset: from },
        }
      if (unit === 'day' && to === 0 && from > -999)
        return { ...row, operator, period: { kind: 'last', days: 1 - from } }
      if (unit === 'day' && from === 0 && to < 999)
        return { ...row, operator, period: { kind: 'next', days: to + 1 } }
    }
    return
  }
  // An operand of a saved condition is a field value. A string need not be a date.
  try {
    if (
      operator === 'within' &&
      typeof value === 'object' &&
      !Array.isArray(value)
    ) {
      const start = parseCalendarDate(value.startDate)
      const end = parseCalendarDate(value.endDate)
      if (compareDates(start, end) <= 0)
        return { ...row, operator: 'between', start, end }
    }
    if (
      typeof value === 'string' &&
      (operator === 'eq' || operator === 'lt' || operator === 'gt')
    )
      return {
        ...row,
        operator:
          operator === 'eq' ? 'on' : operator === 'lt' ? 'before' : 'after',
        day: { kind: 'date', date: parseCalendarDate(value) },
      }
  } catch {
    return
  }
  return
}

function flag(value: boolean): FilterValue {
  return { kind: 'id', id: value ? 'on' : 'off' }
}

// A bare "ne" excludes empty values. Only the pair made in question.ts is editable.
function condition(
  type: RecordType,
  leaf: RecordCondition,
  id: string,
  withEmpty = false,
): FilterCondition | undefined {
  const field = fieldOf(type, leaf)
  if (!field) return
  const row = { id, fieldId: field.id }
  const { operator, value, includeCurrentMember } = leaf
  if (operator === 'is_empty') return { ...row, operator: 'empty' }
  if (operator === 'is_set') return { ...row, operator: 'notEmpty' }
  if (operator === 'ne' && !withEmpty) return
  const shape = field.type
  if (shape.kind === 'date') return dayCondition(row, leaf)
  if (shape.kind === 'flag' && operator === 'eq' && typeof value === 'boolean')
    return {
      ...row,
      operator: withEmpty ? 'noneOf' : 'anyOf',
      values: [flag(withEmpty ? !value : value)],
    }
  if (shape.kind === 'text' && typeof value === 'string' && value !== '') {
    if (operator === 'eq' || operator === 'ne')
      return {
        ...row,
        operator: operator === 'eq' ? 'is' : 'isNot',
        text: value,
      }
    if (operator === 'contains' || operator === 'not_contains')
      return {
        ...row,
        operator: operator === 'contains' ? 'contains' : 'notContains',
        text: value,
      }
  }
  if (
    shape.kind === 'number' &&
    typeof value === 'number' &&
    (operator === 'eq' ||
      operator === 'ne' ||
      operator === 'lt' ||
      operator === 'lte' ||
      operator === 'gt' ||
      operator === 'gte')
  ) {
    const amount = decimalText(shape.unit === 'hours' ? hoursOf(value) : value)
    if (shape.unit === 'hours' && minutesOf(amount) !== value) return
    return { ...row, operator, number: amount }
  }
  if (
    (shape.kind === 'person' || shape.kind === 'options') &&
    (operator === 'any_of' ||
      operator === 'none_of' ||
      (operator === 'all_of' && shape.multiple))
  ) {
    if (includeCurrentMember === true && shape.kind !== 'person') return
    if (value !== undefined && !Array.isArray(value)) return
    const values: FilterValue[] = (value ?? []).map((one) => ({
      kind: 'id',
      id: one,
    }))
    if (includeCurrentMember === true) values.unshift({ kind: 'me' })
    if (values.length === 0) return
    return {
      ...row,
      operator:
        operator === 'any_of'
          ? 'anyOf'
          : operator === 'none_of'
            ? 'noneOf'
            : 'allOf',
      values,
    }
  }
  return
}

function pair(
  type: RecordType,
  first: RecordFilter,
  next: RecordFilter | undefined,
  id: string,
): FilterCondition | undefined {
  if (!next || !('operator' in first) || !('operator' in next)) return
  const field = fieldOf(type, first)
  if (!field || field.id !== fieldOf(type, next)?.id) return
  if (
    next.operator === 'is_empty' &&
    (first.operator === 'ne' ||
      (field.type.kind === 'flag' && first.operator === 'eq'))
  )
    return condition(type, first, id, true)
  if (
    field.type.kind === 'flag' &&
    first.operator === 'eq' &&
    next.operator === 'eq' &&
    first.value === true &&
    next.value === false
  )
    return {
      id,
      fieldId: field.id,
      operator: 'anyOf',
      values: [flag(true), flag(false)],
    }
  return
}

function one(type: RecordType, node: RecordFilter, id: string) {
  if ('operator' in node) return condition(type, node, id)
  if ('any' in node && node.any.length === 2 && node.any[0])
    return pair(type, node.any[0], node.any[1], id)
  return
}

// question.ts flattens adjacent groups with one connector, including the OR for "is not".
function readGroup(
  type: RecordType,
  node: Exclude<RecordFilter, RecordCondition>,
  path: string,
  nested: boolean,
): ViewFilter | undefined {
  const match = 'any' in node ? 'any' : 'all'
  const children = 'any' in node ? node.any : node.all
  const items: (FilterCondition | FilterGroup)[] = []
  for (let index = 0; index < children.length; index++) {
    const child = children.at(index)
    if (!child) return
    const id = path + '.' + String(index)
    const together =
      match === 'any'
        ? pair(type, child, children.at(index + 1), id)
        : undefined
    const row = together ?? one(type, child, id)
    if (row) {
      items.push(row)
      if (together) index++
    } else {
      if (nested || 'operator' in child) return
      const group = readGroup(type, child, id, true)
      if (!group) return
      const conditions = group.items.filter((item) => 'operator' in item)
      items.push({ id, match: group.match, conditions })
    }
  }
  return { match, items }
}

export const empty: ViewFilter = { match: 'all', items: [] }

export function readFilter(type: RecordType, filter: RecordFilter | undefined) {
  if (!filter) return empty
  const row = one(type, filter, 'saved')
  if (row) return { match: 'all', items: [row] } satisfies ViewFilter
  if (!('operator' in filter)) return readGroup(type, filter, 'saved', false)
  return
}

export function readSort(type: RecordType, saved: SavedView): ViewSort[] {
  const sorts: ViewSort[] = []
  for (const key of saved.fieldSorts ?? []) {
    const field = fieldOf(type, key)
    // The order must be shown as a whole. Keep an unavailable order on the server.
    if (!field || !sortKey(type, field.id)) return []
    sorts.push({
      fieldId: field.id,
      direction: key.direction === 'asc' ? 'ascending' : 'descending',
    })
  }
  return sorts
}
