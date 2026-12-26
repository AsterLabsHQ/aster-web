import { useMessages } from '@aster/i18n/work-items'
import type { ViewField } from '@aster/view-query'
import type { WorkItemSchema } from '../types'
import { fieldIcon, kindOf } from './index'
import { everything, ungrouped } from './kind'

// The ids are the ones that a saved query stores.
export function useViewFields({
  statuses,
  fields,
  roles,
  people,
  abilities,
}: WorkItemSchema): readonly ViewField[] {
  const t = useMessages()
  const all: readonly ViewField[] = [
    {
      ...ungrouped,
      filterable: abilities !== undefined,
      id: 'key',
      label: t('gridId'),
      icon: 'Hash',
      type: { kind: 'number' },
    },
    {
      ...ungrouped,
      id: 'title',
      label: t('gridTitle'),
      icon: 'FileText',
      type: { kind: 'text' },
    },
    {
      ...everything,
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
    ...fields.flatMap((field) =>
      kindOf(field.type)
        .queries(field, { t, people })
        .map((query) => ({ ...query, icon: fieldIcon(field, roles) })),
    ),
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
