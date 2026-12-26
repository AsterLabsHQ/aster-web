import { addDays, formatCalendarDate, type CalendarDate } from '@aster/ui'
import { startOfWeek } from '../chart-period'
import type { MyWorkItem, WorkPage } from './api'

const periods = ['overdue', 'today', 'week', 'later', 'undated'] as const
export type Period = (typeof periods)[number]

// The same boundary applies to item dates and to the totals, including at New Year.
export function byDueDate(
  pages: readonly WorkPage[],
  today: CalendarDate,
  weekStartsOn: 0 | 1,
) {
  const now = formatCalendarDate(today)
  const nextWeek = formatCalendarDate(
    addDays(startOfWeek(today, weekStartsOn), 7),
  )
  function periodOf({ dueDate }: { readonly dueDate?: string }): Period {
    if (dueDate === undefined) return 'undated'
    if (dueDate < now) return 'overdue'
    if (dueDate === now) return 'today'
    return dueDate < nextWeek ? 'week' : 'later'
  }
  const totals = new Map<Period, number>()
  for (const entry of pages[0]?.dueDates ?? []) {
    const period = periodOf(entry)
    totals.set(period, (totals.get(period) ?? 0) + entry.count)
  }
  const items = pages.flatMap((page) => page.items)
  return periods.flatMap((period) => {
    const rows = items.filter((item) => periodOf(item) === period)
    if (rows.length === 0) return []
    // Work can move here after the first page, which has the totals, was read.
    const count = Math.max(totals.get(period) ?? 0, rows.length)
    return [{ period, count, items: rows }]
  })
}

// A project can continue on the next page. Two projects can have the same name.
export function byProject(pages: readonly WorkPage[]) {
  const projects = new Map<
    string,
    { id: string; name: string; items: MyWorkItem[] }
  >()
  for (const page of pages)
    for (const item of page.items) {
      const { id, name } = item.project
      const group = projects.get(id)
      if (group) group.items.push(item)
      else projects.set(id, { id, name, items: [item] })
    }
  return [...projects.values()]
}
