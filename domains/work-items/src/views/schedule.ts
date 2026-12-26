import { compareDates, type CalendarDate } from '@aster/ui'
import { fieldOf } from '../fields'
import type { WorkItem, WorkItemDays } from '../types'
import { datesOf, datesValue } from '../values'
import type { ViewContext } from '../view-props'

// The dates of the items, as the Gantt chart and the calendar show and change them.
export function scheduleOf(
  { schema, saves, rules }: Pick<ViewContext, 'schema' | 'saves' | 'rules'>,
  calendar?: WorkItemDays['calendar'],
) {
  const schedule = calendar?.startFieldId ?? schema.roles.schedule
  const other = calendar?.endFieldId
  const last = fieldOf(schema, other)
  const field = fieldOf(schema, schedule)
  const allowed = field !== undefined && field.readOnly !== true
  function pending({ id }: Pick<WorkItem, 'id'>) {
    return (
      (field !== undefined && saves.state(id, field.id) === 'pending') ||
      (last !== undefined && saves.state(id, last.id) === 'pending')
    )
  }
  return {
    pending,
    // One date alone makes a bar of one day. An item that ends before it starts has none.
    days(item: WorkItem) {
      const dates = datesOf(item, schedule)
      const start = dates.start
      const end = other === undefined ? dates.end : datesOf(item, other).start
      const [from, to] = [start ?? end, end ?? start]
      if (!from || !to) return 'none'
      return compareDates(from, to) <= 0
        ? { start: from, end: to }
        : 'impossible'
    },
    editable: (item: WorkItem) =>
      allowed &&
      (rules ? rules.canEdit(item, field.id) : item.readOnly !== true) &&
      (other === undefined ||
        (last !== undefined &&
          last.readOnly !== true &&
          (rules ? rules.canEdit(item, last.id) : item.readOnly !== true))) &&
      !pending(item),
    save: (id: string, start: CalendarDate, end: CalendarDate) => {
      if (!field) return
      const values = new Map([
        [field.id, last ? datesValue({ start }) : datesValue({ start, end })],
      ])
      if (last) values.set(last.id, datesValue({ start: end }))
      void saves.save(
        Array.from(values.keys(), (key) => ({ id, field: key })),
        [{ id, patch: { values } }],
      )
    },
  }
}
