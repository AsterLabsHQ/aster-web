import type { TimeDay, TimeEntry, TimePage } from './api'

export const availableOf = ({ availableMinutes, standardMinutes }: TimeDay) =>
  availableMinutes ?? standardMinutes

// Days that are over, had time for work and have no entry.
export function daysWithoutEntries(days: readonly TimeDay[], today: string) {
  return days.filter(
    (day) =>
      day.workDate < today && availableOf(day) > 0 && day.actualMinutes === 0,
  ).length
}

// The entries of all pages, the newest day first. An entry that moved while the pages
// were read stands on one of them only.
export function byDay(pages: readonly TimePage[]) {
  const seen = new Set<string>()
  const days = new Map<string, TimeEntry[]>()
  for (const { items } of pages)
    for (const entry of items) {
      if (seen.has(entry.id)) continue
      seen.add(entry.id)
      const day = days.get(entry.workDate)
      if (day) day.push(entry)
      else days.set(entry.workDate, [entry])
    }
  const totals = pages.at(-1)?.days ?? []
  return [...days].map(([date, entries]) => ({
    date,
    entries,
    minutes: totals.find(({ workDate }) => workDate === date)?.actualMinutes,
  }))
}
