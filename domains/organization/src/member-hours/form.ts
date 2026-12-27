import {
  diffDays,
  formatCalendarDate,
  parseCalendarDate,
  type CalendarDate,
} from '@aster/ui'
import { durationMinutes, durationText } from '../duration'
import type { Absence, Replacement, Snapshot } from './api'

export type Period = {
  readonly id: number
  readonly start: CalendarDate | undefined
  readonly end: CalendarDate | undefined
  readonly hours: string
}

export type HoursEdit = {
  readonly base: Snapshot
  readonly review: boolean
  readonly inherit: boolean
  readonly daily: string
  readonly periods: readonly Period[]
  readonly next: number
}

export const periodLimit = 200

function period({ startDate, endDate, minutes }: Absence, id: number): Period {
  return {
    id,
    start: parseCalendarDate(startDate),
    end: startDate === endDate ? undefined : parseCalendarDate(endDate),
    hours: durationText(minutes),
  }
}

export function beginHours(base: Snapshot): HoursEdit {
  return {
    base,
    review: false,
    inherit: base.dailyMinutes === undefined,
    daily: durationText(base.dailyMinutes ?? base.standardDailyMinutes),
    periods: base.absences.map(period),
    next: base.absences.length,
  }
}

function matches(row: Period, absence: Absence) {
  return (
    row.start !== undefined &&
    formatCalendarDate(row.start) === absence.startDate &&
    formatCalendarDate(row.end ?? row.start) === absence.endDate &&
    durationMinutes(row.hours) === absence.minutes
  )
}

function sameAbsence(a: Absence, b: Absence) {
  return (
    a.startDate === b.startDate &&
    a.endDate === b.endDate &&
    a.minutes === b.minutes
  )
}

// There are no period IDs. Keep both versions of competing edits so the person
// can resolve overlaps. Untouched periods follow the latest saved list.
export function reviewHours(edit: HoursEdit, latest: Snapshot): HoursEdit {
  const { base } = edit
  const saved = beginHours(latest)
  const untouched = edit.inherit
    ? base.dailyMinutes === undefined
    : base.dailyMinutes !== undefined &&
      durationMinutes(edit.daily) === base.dailyMinutes
  const kept = edit.periods.filter(
    (row) =>
      !base.absences.some((a) => matches(row, a)) ||
      latest.absences.some((a) => matches(row, a)),
  )
  const added = latest.absences.filter(
    (a) =>
      !base.absences.some((old) => sameAbsence(old, a)) &&
      !kept.some((row) => matches(row, a)),
  )
  return {
    base: latest,
    review: true,
    inherit: untouched ? saved.inherit : edit.inherit,
    daily: untouched ? saved.daily : edit.daily,
    periods: [...kept, ...added.map((a, i) => period(a, edit.next + i))],
    next: edit.next + added.length,
  }
}

export function available(edit: HoursEdit) {
  return edit.inherit
    ? edit.base.standardDailyMinutes
    : durationMinutes(edit.daily)
}

export function periodMaximum(edit: HoursEdit, row: Period) {
  const daily = available(edit) ?? 1440
  // The server caps existing periods at the new daily hours when calculating
  // capacity. Reducing the day must not rewrite a saved period as a side effect.
  const saved = edit.base.absences.find((a) => matches(row, a))
  return Math.max(daily, saved?.minutes ?? 0)
}

export type Problem =
  | { readonly reason: 'daily' | 'many' }
  | {
      readonly reason: 'dates' | 'long' | 'overlap' | 'hours'
      readonly id: number
    }

type Request =
  | { readonly problem: Problem }
  | { readonly body: Replacement; readonly unchanged: boolean }

export function hoursRequest(edit: HoursEdit): Request {
  const { base, periods } = edit
  const daily = available(edit)
  if (daily === undefined || daily === 0)
    return { problem: { reason: 'daily' } }
  if (periods.length > periodLimit) return { problem: { reason: 'many' } }
  const rows: { id: number; absence: Absence }[] = []
  for (const row of periods) {
    const { id, start, hours } = row
    if (!start || start.year < 1 || (row.end && row.end.year < 1))
      return { problem: { reason: 'dates', id } }
    const end = row.end ?? start
    const days = diffDays(start, end)
    if (days < 0) return { problem: { reason: 'dates', id } }
    if (days >= 366) return { problem: { reason: 'long', id } }
    const minutes = durationMinutes(hours)
    if (
      minutes === undefined ||
      (minutes > daily && minutes > periodMaximum(edit, row))
    )
      return { problem: { reason: 'hours', id } }
    rows.push({
      id,
      absence: {
        startDate: formatCalendarDate(start),
        endDate: formatCalendarDate(end),
        minutes,
      },
    })
  }
  rows.sort((a, b) => a.absence.startDate.localeCompare(b.absence.startDate))
  const absences: Absence[] = []
  for (const { id, absence } of rows) {
    const previous = absences.at(-1)
    if (previous && previous.endDate >= absence.startDate)
      return { problem: { reason: 'overlap', id } }
    absences.push(absence)
  }
  const dailyMinutes = edit.inherit ? undefined : daily
  return {
    body: {
      expectedRevision: base.revision,
      ...(dailyMinutes !== undefined && { dailyMinutes }),
      absences,
    },
    unchanged:
      dailyMinutes === base.dailyMinutes &&
      absences.length === base.absences.length &&
      absences.every((value, index) => {
        const old = base.absences.at(index)
        return old !== undefined && sameAbsence(old, value)
      }),
  }
}
