import { currentDay } from '@aster/i18n'
import {
  addDays,
  compareDates,
  formatCalendarDate,
  type CalendarDate,
} from '@aster/ui'
import type { SpaceAuditEntry } from '../data/audit'

// A page that stays open over midnight counts from its newest answer.
export function dayOfAnswer(
  answer: { readonly at: number } | undefined,
  opened: CalendarDate,
) {
  return answer ? currentDay(new Date(answer.at)) : opened
}

// The first moment of a day where the person is.
function dayStart({ year, month, day }: CalendarDate) {
  return new Date(year, month - 1, day).toISOString()
}

// Whole days, both included, as the bounds of the server: it leaves out `to`.
export function dateRangeToBounds(
  start: CalendarDate | undefined,
  end: CalendarDate | undefined,
): { readonly from?: string; readonly to?: string } {
  return {
    ...(start !== undefined && { from: dayStart(start) }),
    ...(end !== undefined && { to: dayStart(addDays(end, 1)) }),
  }
}

export type AuditDayGroup = {
  readonly key: string
  readonly kind: 'today' | 'yesterday' | 'date'
  readonly date: CalendarDate
  readonly items: readonly SpaceAuditEntry[]
}

function localDay(iso: string): CalendarDate {
  const moment = new Date(iso)
  return {
    year: moment.getFullYear(),
    month: moment.getMonth() + 1,
    day: moment.getDate(),
  }
}

// Groups audit entries (already ordered newest first) by the viewer's local day.
export function groupAuditByDay(
  items: readonly SpaceAuditEntry[],
  today: CalendarDate,
): readonly AuditDayGroup[] {
  const yesterday = addDays(today, -1)
  const groups: {
    readonly key: string
    readonly kind: 'today' | 'yesterday' | 'date'
    readonly date: CalendarDate
    readonly items: SpaceAuditEntry[]
  }[] = []
  const byKey = new Map<string, (typeof groups)[number]>()
  for (const item of items) {
    const date = localDay(item.occurredAt)
    const key = formatCalendarDate(date)
    let group = byKey.get(key)
    if (!group) {
      const kind =
        compareDates(date, today) === 0
          ? 'today'
          : compareDates(date, yesterday) === 0
            ? 'yesterday'
            : 'date'
      group = { key, kind, date, items: [] }
      byKey.set(key, group)
      groups.push(group)
    }
    group.items.push(item)
  }
  return groups
}
