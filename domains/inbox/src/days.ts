import type { Notification } from './api'

type Today = {
  readonly year: number
  readonly month: number
  readonly day: number
}
type DayName = 'today' | 'yesterday' | 'earlier'
export type Day = {
  readonly name: DayName
  readonly items: readonly Notification[]
}

// The messages below the day of their last event, in the time zone of the person.
// The newest day comes first, and the messages keep their order.
export function byDay(
  items: readonly Notification[],
  { year, month, day }: Today,
): readonly Day[] {
  const today = new Date(year, month - 1, day).getTime()
  const yesterday = new Date(year, month - 1, day - 1).getTime()
  function nameOf({ latestAt }: Notification): DayName {
    const moment = Date.parse(latestAt)
    if (moment >= today) return 'today'
    return moment >= yesterday ? 'yesterday' : 'earlier'
  }
  return (['today', 'yesterday', 'earlier'] as const).flatMap((name) => {
    const found = items.filter((one) => nameOf(one) === name)
    return found.length === 0 ? [] : [{ name, items: found }]
  })
}
