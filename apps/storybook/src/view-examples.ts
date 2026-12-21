import { useMessages } from '@aster/i18n'
import type {
  PeopleSource,
  ViewField,
  ViewQueryLabels,
} from '@aster/view-query'
import { useState } from 'react'
import { useFormChoices } from './form-examples'
import { usePanelLabels } from './panel-labels'
import { useReorderLabels } from './reorder-labels'
import { requestPeople } from './view-query-server'

export function useLabels(): ViewQueryLabels {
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
    joinValues: ([first = '', second]) =>
      second === undefined ? first : t('viewValues', { first, second }),
    formatNumber: (number) => t('viewNumber', { number }),
    countText: (count) => t('badgeCount', { count }),
    removeChip: (label) => t('tagRemove', { label }),
  }
}

export function useFields(longName = false) {
  const t = useMessages()
  const { people, statuses } = useFormChoices(longName)
  const [search] = useState(
    (): PeopleSource['search'] => (query, signal) =>
      requestPeople(people, query, signal),
  )
  const labels = [
    { kind: 'option', id: 'web', hue: 'blue', label: t('gridWeb') },
    { kind: 'option', id: 'mobile', hue: 'orange', label: t('gridMobile') },
    { kind: 'option', id: 'ux', hue: 'purple', label: t('gridUX') },
    { kind: 'option', id: 'platform', hue: 'teal', label: t('gridPlatform') },
  ] as const
  const common = { filterable: true, sortable: true, groupable: true }
  const fields: ViewField[] = [
    {
      ...common,
      id: 'status',
      label: t('gridStatus'),
      icon: 'CircleCheck',
      type: { kind: 'options', multiple: false, options: statuses },
    },
    {
      ...common,
      id: 'title',
      label: t('gridTitle'),
      icon: 'FileText',
      type: { kind: 'text' },
    },
    {
      ...common,
      id: 'owner',
      label: t('gridOwner'),
      icon: 'User',
      type: {
        kind: 'people',
        multiple: false,
        people: {
          search,
          find: (id) => people.find((person) => person.id === id),
        },
      },
    },
    {
      ...common,
      id: 'due',
      label: t('gridEnd'),
      icon: 'Calendar',
      type: { kind: 'date' },
    },
    {
      ...common,
      id: 'estimate',
      label: t('gridEstimate'),
      icon: 'Hash',
      type: { kind: 'number' },
    },
    {
      ...common,
      id: 'labels',
      label: t('gridTags'),
      icon: 'Bookmark',
      type: { kind: 'options', multiple: true, options: labels },
    },
  ]
  return { fields, statuses, people, labels }
}
