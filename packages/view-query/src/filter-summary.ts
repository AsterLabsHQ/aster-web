import { formatCalendarDate } from '@aster/ui'
import {
  isUnknown,
  type FilterCondition,
  type ViewField,
  type ViewFilter,
} from './model'
import type { OrderLabels } from './order-panel'
import { periodKey, type PanelLabels } from './panel-labels'

export type ViewQueryLabels = PanelLabels & {
  readonly order: OrderLabels
  readonly formatNumber: (value: string) => string
  readonly countText: (count: number) => string
  readonly filter: string
  readonly filterCount: (count: number) => string
  readonly searchLabel: string
  readonly searchClear: string
  readonly searchPlaceholder: string
  readonly busy: string
  readonly or: string
  readonly moreText: (n: number) => string
  readonly moreLabel: (n: number) => string
  readonly groupCount: (match: 'all' | 'any', n: number) => string
  readonly valueCount: (
    operator: 'anyOf' | 'noneOf' | 'allOf',
    n: number,
    first: string | undefined,
  ) => string
  readonly chipIs: string
  readonly chipIsNot: string
  readonly removeChip: (name: string) => string
  readonly rollingDays: (kind: 'last' | 'next', days: number) => string
  readonly joinValues: (values: readonly string[]) => string
}

function describe(
  row: FilterCondition,
  field: ViewField,
  labels: ViewQueryLabels,
) {
  const op = labels.operator(row.operator)
  if ('text' in row) return [op, row.text].join(' ')
  if ('number' in row) {
    const { type } = field
    const value =
      type.kind === 'number' && type.format
        ? type.format(row.number)
        : row.number
    return [op, labels.formatNumber(value)].join(' ')
  }
  if ('day' in row)
    return [
      op,
      row.day.kind === 'today'
        ? labels.today
        : formatCalendarDate(row.day.date),
    ].join(' ')
  if ('start' in row)
    return [
      op,
      labels.formatRange(
        formatCalendarDate(row.start),
        formatCalendarDate(row.end),
      ),
    ].join(' ')
  if ('period' in row) {
    const p = row.period
    return [
      op,
      p.kind === 'calendar'
        ? labels.periods(periodKey(p))
        : labels.rollingDays(p.kind, p.days),
    ].join(' ')
  }
  if ('values' in row) {
    const { type } = field
    const names = row.values.map((v) =>
      v.kind === 'me'
        ? labels.me
        : type.kind === 'people'
          ? type.people.find(v.id)?.label
          : type.kind === 'options'
            ? type.options.find((choice) => choice.id === v.id)?.label
            : undefined,
    )
    const known = names.filter((n) => n !== undefined)
    if (names.length > 2 || known.length !== names.length)
      return labels.valueCount(
        row.operator,
        names.length,
        names.length > 2 ? known[0] : undefined,
      )
    const verb =
      row.operator === 'anyOf'
        ? labels.chipIs
        : row.operator === 'noneOf'
          ? labels.chipIsNot
          : op
    return [verb, labels.joinValues(known)].join(' ')
  }
  return op
}

export function chipLabel(
  item: ViewFilter['items'][number],
  fields: readonly ViewField[],
  labels: ViewQueryLabels,
) {
  if ('conditions' in item)
    return { text: labels.groupCount(item.match, item.conditions.length) }
  const field = fields.find((f) => f.id === item.fieldId)
  if (!field) return { text: labels.unknownField, invalid: true }
  if (isUnknown(item, field))
    return { field: field.label, text: labels.unknownValue, invalid: true }
  return { field: field.label, text: describe(item, field, labels) }
}
