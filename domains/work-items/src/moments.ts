import { useLocale } from '@aster/i18n'
import type { CalendarDate } from '@aster/ui'

// The day of the person who looks at the page.
export function currentDay(): CalendarDate {
  const now = new Date()
  return {
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    day: now.getDate(),
  }
}

// When something happened, in the time zone of the person.
export function useMomentTexts(today: CalendarDate) {
  const locale = useLocale()
  const time = { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } as const
  const full = new Intl.DateTimeFormat(locale, {
    dateStyle: 'full',
    timeStyle: 'short',
    hourCycle: 'h23',
  })
  const thisYear = new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
    ...time,
  })
  const otherYear = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' })
  return (moment: Date) => ({
    text: (moment.getFullYear() === today.year ? thisYear : otherYear).format(
      moment,
    ),
    full: full.format(moment),
  })
}
