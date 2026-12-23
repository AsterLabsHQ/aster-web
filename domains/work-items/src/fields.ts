import { useMessages } from '@aster/i18n'
import type { ViewField } from '@aster/view-query'
import type { WorkItemSchema } from './types'

// The ids are the ones that a saved query stores.
export function useViewFields({
  statuses,
  priorities,
  labels,
  people,
}: WorkItemSchema): readonly ViewField[] {
  const t = useMessages()
  const common = { filterable: true, sortable: true, groupable: true }
  const once = { ...common, groupable: false }
  return [
    {
      ...once,
      filterable: false,
      id: 'key',
      label: t('gridId'),
      icon: 'Hash',
      type: { kind: 'text' },
    },
    {
      ...common,
      id: 'status',
      label: t('gridStatus'),
      icon: 'CircleCheck',
      type: {
        kind: 'options',
        multiple: false,
        options: statuses.map(({ id, label, hue, variant }) => ({
          kind: 'option',
          id,
          label,
          hue,
          variant,
        })),
      },
    },
    {
      ...common,
      id: 'priority',
      label: t('gridPriority'),
      icon: 'Flag',
      type: {
        kind: 'options',
        multiple: false,
        options: priorities.map((choice) => ({ kind: 'option', ...choice })),
      },
    },
    {
      ...common,
      id: 'owner',
      label: t('gridOwner'),
      icon: 'User',
      type: { kind: 'people', multiple: false, people },
    },
    {
      ...once,
      id: 'title',
      label: t('gridTitle'),
      icon: 'FileText',
      type: { kind: 'text' },
    },
    {
      ...once,
      id: 'start',
      label: t('gridStart'),
      icon: 'Calendar',
      type: { kind: 'date' },
    },
    {
      ...common,
      id: 'due',
      label: t('gridEnd'),
      icon: 'Calendar',
      type: { kind: 'date' },
    },
    {
      ...once,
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
      type: {
        kind: 'options',
        multiple: true,
        options: labels.map((choice) => ({ kind: 'option', ...choice })),
      },
    },
  ]
}
