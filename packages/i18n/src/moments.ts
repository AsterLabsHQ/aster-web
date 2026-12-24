import type { Locale } from './catalog'

type Day = {
  readonly year: number
  readonly month: number
  readonly day: number
}

// The day of the person who looks at the page.
export function currentDay(): Day {
  const now = new Date()
  return {
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    day: now.getDate(),
  }
}

// When something happened, in the time zone of the person.
export function momentTexts(locale: Locale, today: Day) {
  const time = { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } as const
  const clock = new Intl.DateTimeFormat(locale, time)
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
    // Enough below a heading that names the day.
    time: clock.format(moment),
    text: (moment.getFullYear() === today.year ? thisYear : otherYear).format(
      moment,
    ),
    full: full.format(moment),
  })
}
