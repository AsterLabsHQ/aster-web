import { hoursOf, isAmount } from '../fields/numbers'
import type { WorkTimeEntry, WorkTimePage, WorkTimeSummary } from './api'

export const maxDescriptionLength = 2000

const minMinutes = 1
const maxMinutes = 1440

// Converts decimal hours to rounded whole minutes within one day.
export function parseHoursToMinutes(text: string): number | undefined {
  const trimmed = text.trim()
  if (!isAmount(trimmed, 'hours')) return undefined
  const minutes = Math.round(Number(trimmed) * 60)
  return minutes >= minMinutes && minutes <= maxMinutes ? minutes : undefined
}

export function hoursInputOf(minutes: number): string {
  return String(hoursOf(minutes))
}

export function splitMinutes(total: number) {
  return { hours: Math.floor(total / 60), minutes: total % 60 }
}

// The entries of all pages in the order of the server: the newest day first. One that moved
// to another day can stand on two pages until both are read again.
export function entriesOf(
  pages: readonly WorkTimePage[],
): readonly WorkTimeEntry[] {
  const byId = new Map<string, WorkTimeEntry>()
  for (const { items } of pages)
    for (const entry of items) {
      const other = byId.get(entry.id)
      if (!other || other.revision < entry.revision) byId.set(entry.id, entry)
    }
  const entries = [...byId.values()]
  entries.sort(
    (a, b) => b.workDate.localeCompare(a.workDate) || b.id.localeCompare(a.id),
  )
  return entries
}

// The totals of an item count what was logged on the item itself, not on its nodes.
export function minutesOf(entry: WorkTimeEntry | undefined): number {
  return entry === undefined || entry.nodeId !== undefined ? 0 : entry.minutes
}

export function addMinutes(
  summary: WorkTimeSummary | null,
  me: string,
  minutes: number,
): WorkTimeSummary | null {
  if (summary === null) return null
  const own = summary.groups.find(({ memberId }) => memberId === me)
  return {
    totalMinutes: summary.totalMinutes + minutes,
    groups: [
      ...summary.groups.filter((group) => group !== own),
      { memberId: me, totalMinutes: (own?.totalMinutes ?? 0) + minutes },
    ],
  }
}
