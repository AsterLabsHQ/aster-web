import { useMessages } from '@aster/i18n'
import type { ViewField } from '@aster/view-query'
import { fieldIcon, useFieldTexts } from './field-kinds'
import type { WorkItemField, WorkItemSchema } from './types'

// A query names each end of a range on its own.
export function rangeFields(id: string) {
  return { start: id + '.start', end: id + '.end' }
}

// The ids are the ones that a saved query stores.
export function useViewFields({
  statuses,
  fields,
  roles,
  people,
  abilities,
}: WorkItemSchema): readonly ViewField[] {
  const t = useMessages()
  const { flags } = useFieldTexts()
  const common = { filterable: true, sortable: true, groupable: true }
  const once = { ...common, groupable: false }
  function view(field: WorkItemField): readonly ViewField[] {
    const { id, name, type } = field
    const same = { id, label: name, icon: fieldIcon(field, roles) }
    switch (type.kind) {
      case 'text':
        return [
          {
            ...same,
            ...once,
            sortable: type.format === 'line' || type.format === 'link',
            type: { kind: 'text' },
          },
        ]
      case 'number':
        return [{ ...same, ...once, type: { kind: 'number' } }]
      case 'options':
        return [
          {
            ...same,
            ...common,
            type: {
              kind: 'options',
              multiple: type.multiple,
              options: type.options.map((choice) => ({
                kind: 'option',
                ...choice,
              })),
            },
          },
        ]
      // The server compares whole words, and the bar knows none of them.
      case 'tags':
        return []
      case 'person':
        return [
          {
            ...same,
            ...common,
            type: { kind: 'people', multiple: type.multiple, people },
          },
        ]
      case 'date':
        return [{ ...same, ...common, type: { kind: 'date' } }]
      case 'dateRange': {
        const ends = rangeFields(id)
        return [
          {
            ...same,
            ...once,
            id: ends.start,
            label: t('itemsRangeStart', { field: name }),
            type: { kind: 'date' },
          },
          {
            ...same,
            ...common,
            id: ends.end,
            label: t('itemsRangeEnd', { field: name }),
            type: { kind: 'date' },
          },
        ]
      }
      case 'flag':
        return [
          {
            ...same,
            ...common,
            type: {
              kind: 'options',
              multiple: false,
              options: [flags.on, flags.off].map((choice) => ({
                kind: 'option',
                ...choice,
              })),
            },
          },
        ]
    }
  }
  const all: readonly ViewField[] = [
    {
      ...once,
      filterable: false,
      id: 'key',
      label: t('gridId'),
      icon: 'Hash',
      type: { kind: 'text' },
    },
    {
      ...once,
      id: 'title',
      label: t('gridTitle'),
      icon: 'FileText',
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
    ...fields.flatMap(view),
  ]
  if (!abilities) return all
  return all.flatMap((field) => {
    const can = abilities(field.id)
    const shown = {
      ...field,
      filterable: field.filterable && can.filterable,
      sortable: field.sortable && can.sortable,
      groupable: field.groupable && can.groupable,
    }
    return shown.filterable || shown.sortable || shown.groupable ? [shown] : []
  })
}
