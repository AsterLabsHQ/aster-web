import type { CalendarScale } from '@aster/calendar'
import type {
  WorkItem,
  WorkItemDisplay,
  WorkItemField,
  WorkItemSchema,
  WorkItemStatus,
} from './types'
import { currentStatus, type ViewContext } from './view-props'

export const statusColor = 'status'

// The fields whose options can color an item: it has one of them at most.
export function colorFields({ fields }: WorkItemSchema) {
  return fields.filter(({ type }) => type.kind === 'options' && !type.multiple)
}

type ItemColor = Pick<WorkItemStatus, 'hue' | 'label'> & {
  // Without it the color stands for the status.
  readonly field?: WorkItemField
}

// What the color of an item says. Nothing for an empty field, and for one that is gone.
export function itemColor(
  item: WorkItem,
  context: Pick<ViewContext, 'schema' | 'rules'>,
  color: WorkItemDisplay['color'],
): ItemColor | undefined {
  if (color === statusColor) return currentStatus(item, context)
  const field = colorFields(context.schema).find(({ id }) => id === color)
  if (field?.type.kind !== 'options') return
  const value = item.values.get(field.id)
  const [chosen] = value?.kind === 'ids' ? value.ids : []
  const option = field.type.options.find(({ id }) => id === chosen)
  return option && { hue: option.hue, label: option.label, field }
}

export function chartScale({ scale = 'day' }: WorkItemDisplay) {
  return scale
}

// The calendar has only two of the scales. The others are closer to a month.
export function calendarScale({ scale }: WorkItemDisplay): CalendarScale {
  return scale === 'week' ? 'week' : 'month'
}
