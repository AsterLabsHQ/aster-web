import type { CalendarLabels } from '@aster/calendar'
import { useMessages } from '@aster/i18n/work-items'
import {
  compareDates,
  dayNames,
  monthName,
  weekdayNames,
  type CalendarDate,
} from '@aster/ui'
import { useDateLabels, useDateTexts } from './dates'

export function useCalendarLabels(
  locale: 'en' | 'zh-CN',
  today: CalendarDate,
): CalendarLabels {
  const t = useMessages()
  const { date, range } = useDateTexts(today)
  const { weekStartsOn } = useDateLabels(locale)
  const nameOf = dayNames(locale)
  const written = (text: string) => t('viewDate', { date: text })
  return {
    month: (day) => written(monthName(locale, day)),
    weekdays: weekdayNames(locale, weekStartsOn).map(({ name, text }) => ({
      name: written(name),
      text: written(text),
    })),
    dayNumber: ({ day }) => t('viewNumber', { number: String(day) }),
    dayName: (day) => written(nameOf(day)),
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
