import type { CalendarLabels } from '@aster/calendar'
import { useMessages } from '@aster/i18n/work-items'
import { compareDates, type CalendarDate } from '@aster/ui'
import { useDateTexts } from './dates'

export function useCalendarLabels(today: CalendarDate): CalendarLabels {
  const t = useMessages()
  const { date, range } = useDateTexts(today)
  return {
    previous: t('chartPrevious'),
    next: t('chartNext'),
    today: t('timelineToday'),
    loading: t('viewBusy'),
    more: (count) => t('calendarMore', { count }),
    add: (day) => t('calendarAdd', { day }),
    addHere: t('itemsNew'),
    join: (first, second) => t('calendarJoined', { first, second }),
    itemCount: (count) => t('gridItems', { count }),
    emptyDay: t('calendarEmpty'),
    dates: (start, end) =>
      compareDates(start, end) === 0 ? date(start) : range(start, end),
  }
}
