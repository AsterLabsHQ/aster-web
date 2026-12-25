import { useMessages } from '@aster/i18n/work-items'
import type { PanelLabels } from '@aster/view-query'
import { usePickerLabels } from './picker-labels'

export function usePanelLabels(): PanelLabels {
  const t = useMessages()
  const { labels } = usePickerLabels()
  return {
    formatRange: (start, end) => t('timelineDateRange', { start, end }),
    operator(key) {
      switch (key) {
        case 'contains':
          return t('panelContains')
        case 'notContains':
          return t('panelNotContains')
        case 'is':
          return t('panelIs')
        case 'isNot':
          return t('panelIsNot')
        case 'eq':
          return t('panelEq')
        case 'ne':
          return t('panelNe')
        case 'lt':
          return t('panelLt')
        case 'lte':
          return t('panelLte')
        case 'gt':
          return t('panelGt')
        case 'gte':
          return t('panelGte')
        case 'anyOf':
          return t('panelAnyOf')
        case 'noneOf':
          return t('panelNoneOf')
        case 'allOf':
          return t('panelAllOf')
        case 'on':
          return t('panelOn')
        case 'before':
          return t('panelBefore')
        case 'after':
          return t('panelAfter')
        case 'between':
          return t('panelBetween')
        case 'within':
          return t('panelWithin')
        case 'empty':
          return t('panelEmpty')
        case 'notEmpty':
          return t('panelNotEmpty')
      }
    },
    periods(key) {
      switch (key) {
        case 'thisWeek':
          return t('panelThisWeek')
        case 'lastWeek':
          return t('panelLastWeek')
        case 'nextWeek':
          return t('panelNextWeek')
        case 'thisMonth':
          return t('panelThisMonth')
        case 'lastMonth':
          return t('panelLastMonth')
        case 'nextMonth':
          return t('panelNextMonth')
        case 'last':
          return t('panelLast')
        case 'next':
          return t('panelNext')
      }
    },
    me: t('panelMe'),
    exactDate: t('panelExactDate'),
    unknownField: t('panelUnknownField'),
    unknownValue: t('panelUnknownValue'),
    addCondition: t('panelAddCondition'),
    groupLimit: t('panelGroupLimit'),
    addGroup: t('panelAddGroup'),
    clearAll: t('panelClearAll'),
    removeGroup: t('panelRemoveGroup'),
    removeItem: t('panelRemoveItem'),
    match: t('panelMatch'),
    matchAll: t('panelMatchAll'),
    matchAny: t('panelMatchAny'),
    field: t('panelField'),
    chooseField: t('panelChooseField'),
    chooseValue: t('panelChooseValue'),
    chooseDate: t('panelChooseDate'),
    chooseDates: t('panelChooseDates'),
    peoplePicker: { ...labels, search: t('panelSearchPeople') },
    invalidNumber: t('panelInvalidNumber'),
    invalidDays: t('panelInvalidDays'),
    today: t('timelineToday'),
    fieldPicker: { ...labels, search: t('panelSearchFields') },
    valuePicker: { ...labels, search: t('panelSearchValues') },
    value: (field) => t('panelValue', { field }),
    fieldOperator: (field) => t('panelFieldOperator', { field }),
    removeCondition: (field) => t('panelRemoveCondition', { field }),
    limit: (count) => t('panelLimit', { count }),
  }
}
