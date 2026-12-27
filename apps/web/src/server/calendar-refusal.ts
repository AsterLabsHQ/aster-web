import type { CalendarRefusal } from '@aster/organization/work-calendar'

export function calendarRefusal(status: number, code: string): CalendarRefusal {
  if (status === 409 && code === 'stale_work_calendar_revision') return 'stale'
  if (status === 403) return 'forbidden'
  if (
    status === 400 &&
    (code === 'invalid_work_calendar' || code === 'invalid_work_calendar_range')
  )
    return 'invalid'
  return 'failed'
}
