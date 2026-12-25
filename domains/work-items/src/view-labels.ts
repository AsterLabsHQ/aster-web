import { useMessages } from '@aster/i18n/work-items'
import type { ViewQueryLabels } from '@aster/view-query'
import { usePanelLabels } from './panel-labels'
import { useReorderLabels } from './reorder-labels'

export function useViewLabels(): ViewQueryLabels {
  const t = useMessages()
  return {
    ...usePanelLabels(),
    order: {
      sort: t('viewSort'),
      group: t('viewGroup'),
      addSort: t('viewAddSort'),
      addGroup: t('viewAddGroup'),
      sortLimit: t('viewSortLimit'),
      groupLimit: t('viewGroupLimit'),
      sortCount: (count) => t('viewSortCount', { count }),
      groupingCount: (count) => t('viewGroupCount', { count }),
      remove: (label) => t('tagRemove', { label }),
      direction: (name) => t('viewDirection', { name }),
      ascending: {
        text: t('viewAscendingText'),
        number: t('viewAscendingNumber'),
        date: t('viewAscendingDate'),
        options: t('viewAscendingOptions'),
      },
      descending: {
        text: t('viewDescendingText'),
        number: t('viewDescendingNumber'),
        date: t('viewDescendingDate'),
        options: t('viewDescendingOptions'),
      },
      reorder: useReorderLabels(),
    },
    searchClear: t('viewClearSearch'),
    filter: t('buttonGhost'),
    filterCount: (count) => t('viewCount', { count }),
    searchLabel: t('viewSearch'),
    searchPlaceholder: t('viewPlaceholder'),
    busy: t('viewBusy'),
    or: t('viewOr'),
    moreText: (count) => t('gridMore', { count }),
    moreLabel: (count) => t('viewMore', { count }),
    groupCount: (match, count) =>
      match === 'all' ? t('viewAll', { count }) : t('viewAny', { count }),
    valueCount: (op, count, first) =>
      first !== undefined && op === 'anyOf'
        ? t('viewAnyNamed', { first, count })
        : op === 'anyOf'
          ? t('viewAnyOf', { count })
          : op === 'noneOf'
            ? t('viewNoneOf', { count })
            : t('viewAllOf', { count }),
    chipIs: t('panelIs'),
    chipIsNot: t('panelIsNot'),
    rollingDays: (kind, count) =>
      kind === 'last' ? t('viewLast', { count }) : t('viewNext', { count }),
    joinValues: ([first = '', ...rest]) =>
      rest.reduce(
        (all, next) => t('viewValues', { first: all, second: next }),
        first,
      ),
    formatNumber: (number) => t('viewNumber', { number }),
    countText: (count) => t('badgeCount', { count }),
    removeChip: (label) => t('tagRemove', { label }),
  }
}
