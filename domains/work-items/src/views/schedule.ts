import { compareDates, type CalendarDate } from '@aster/ui'
import { fieldOf } from '../fields'
import type { WorkItem } from '../types'
import { datesOf, datesValue } from '../values'
import type { ViewContext } from '../view-props'

// The dates of the items, as the Gantt chart and the calendar show and change them.
export function scheduleOf({
  schema,
  saves,
  rules,
}: Pick<ViewContext, 'schema' | 'saves' | 'rules'>) {
  const { schedule } = schema.roles
  const field = fieldOf(schema, schedule)
  const allowed = field !== undefined && field.readOnly !== true
  function pending({ id }: Pick<WorkItem, 'id'>) {
    return field !== undefined && saves.state(id, field.id) === 'pending'
  }
  return {
    pending,
    // One date alone makes a bar of one day. An item that ends before it starts has none.
    days(item: WorkItem) {
      const { start, end } = datesOf(item, schedule)
      const [from, to] = [start ?? end, end ?? start]
      if (!from || !to) return 'none'
      return compareDates(from, to) <= 0
        ? { start: from, end: to }
        : 'impossible'
    },
    editable: (item: WorkItem) =>
      allowed &&
      (rules ? rules.canEdit(item, field.id) : item.readOnly !== true) &&
      !pending(item),
    save: (id: string, start: CalendarDate, end: CalendarDate) => {
      if (!field) return
      const values = new Map([[field.id, datesValue({ start, end })]])
      void saves.save([{ id, field: field.id }], [{ id, patch: { values } }])
    },
  }
}
