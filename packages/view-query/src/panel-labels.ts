import type { SearchSelectProps } from '@aster/ui'
import type { FilterPeriod, Operator } from './model'

export function periodKey(period: FilterPeriod) {
  if (period.kind !== 'calendar') return period.kind
  if (period.unit === 'week')
    return period.offset === -1
      ? 'lastWeek'
      : period.offset === 1
        ? 'nextWeek'
        : 'thisWeek'
  return period.offset === -1
    ? 'lastMonth'
    : period.offset === 1
      ? 'nextMonth'
      : 'thisMonth'
}

export type PanelLabels = {
  readonly formatRange: (start: string, end: string) => string
  readonly operator: (key: Operator) => string
  readonly periods: (key: ReturnType<typeof periodKey>) => string
  readonly me: string
  readonly today: string
  readonly exactDate: string
  readonly unknownField: string
  readonly unknownValue: string
  readonly addCondition: string
  readonly groupLimit: string
  readonly addGroup: string
  readonly clearAll: string
  readonly removeGroup: string
  readonly removeItem: string
  readonly match: string
  readonly matchAll: string
  readonly matchAny: string
  readonly field: string
  readonly chooseField: string
  readonly chooseValue: string
  readonly chooseDate: string
  readonly chooseDates: string
  readonly peoplePicker: SearchSelectProps['labels']
  readonly value: (field: string) => string
  readonly fieldOperator: (field: string) => string
  readonly removeCondition: (field: string) => string
  readonly limit: (count: number) => string
  readonly invalidNumber: string
  readonly invalidDays: string
  readonly fieldPicker: SearchSelectProps['labels']
  readonly valuePicker: SearchSelectProps['labels']
}
