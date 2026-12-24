import { hoursOf, isAmount } from '../numbers'
import type { WorkTimeEntry } from './api'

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

// Keeps newest-first order matching the server: workDate descending, then id descending.
export function insertEntry(
  items: readonly WorkTimeEntry[],
  added: WorkTimeEntry,
): readonly WorkTimeEntry[] {
  const rest = items.filter(({ id }) => id !== added.id)
  const next = [...rest, added]
  next.sort(
    (a, b) => b.workDate.localeCompare(a.workDate) || b.id.localeCompare(a.id),
  )
  return next
}
