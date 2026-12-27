import { daysInMonth, formatCalendarDate, type CalendarDate } from '@aster/ui'
import { durationMinutes, durationText } from '../duration'
import type { CalendarInput, CalendarRule, Published } from './api'

// An entry keeps its identity when moved, even if two rules have the same date.
export type RuleEntry = {
  readonly id: string
  readonly rule: CalendarRule
}
export type CalendarDraft = {
  readonly weekdays: readonly number[]
  readonly standard: string
  readonly limit: string
  readonly region: string
  readonly entries: readonly RuleEntry[]
}

export function calendarDraft(value: Published): CalendarDraft {
  return {
    weekdays: value.workingWeekdays,
    standard: durationText(value.standardDailyMinutes),
    limit: durationText(value.dailyWorkTimeLimitMinutes ?? 0),
    region: value.holidayRegion ?? '',
    entries: (value.rules ?? []).map((rule, index) => ({
      id: String(index),
      rule,
    })),
  }
}

function rulesDiffer(base: Published, entries: readonly RuleEntry[]) {
  return (
    (base.rules?.length ?? 0) !== entries.length ||
    entries.some(({ rule }, index) => {
      const other = base.rules?.at(index)
      return (
        rule.date !== other?.date ||
        rule.working !== other.working ||
        rule.repeatEveryDays !== other.repeatEveryDays ||
        rule.untilDate !== other.untilDate
      )
    })
  )
}

export function calendarRequest(base: Published, draft: CalendarDraft) {
  const standard = durationMinutes(draft.standard)
  const limit = durationMinutes(draft.limit)
  if (
    standard === undefined ||
    standard === 0 ||
    limit === undefined ||
    draft.weekdays.length === 0
  )
    return undefined
  const hoursChanged = standard !== base.standardDailyMinutes
  const limitChanged = limit !== (base.dailyWorkTimeLimitMinutes ?? 0)
  const daysChanged =
    base.workingWeekdays.length !== draft.weekdays.length ||
    draft.weekdays.some((day) => !base.workingWeekdays.includes(day))
  // Omitting either duration keeps it. The region and rule list are replacements.
  const body: CalendarInput = {
    revision: base.revision,
    workingWeekdays: draft.weekdays,
    holidayRegion: draft.region,
    rules: draft.entries.map(({ rule }) => rule),
    ...(hoursChanged && { standardDailyMinutes: standard }),
    ...(limitChanged && { dailyWorkTimeLimitMinutes: limit }),
  }
  return {
    body,
    changed:
      hoursChanged ||
      limitChanged ||
      daysChanged ||
      draft.region !== (base.holidayRegion ?? '') ||
      rulesDiffer(base, draft.entries),
  }
}

export function reviewCalendar(
  base: Published,
  draft: CalendarDraft,
  latest: Published,
): CalendarDraft {
  const saved = calendarDraft(latest)
  const old = calendarDraft(base)
  const weekdays = [1, 2, 3, 4, 5, 6, 7].filter((day) => {
    const picked = draft.weekdays.includes(day)
    return picked !== old.weekdays.includes(day)
      ? picked
      : saved.weekdays.includes(day)
  })
  // Rules have no server ID. Combining two edited lists would change precedence.
  return {
    weekdays,
    standard:
      durationMinutes(draft.standard) === base.standardDailyMinutes
        ? saved.standard
        : draft.standard,
    limit:
      durationMinutes(draft.limit) === (base.dailyWorkTimeLimitMinutes ?? 0)
        ? saved.limit
        : draft.limit,
    region: old.region === draft.region ? saved.region : draft.region,
    entries: rulesDiffer(base, draft.entries) ? draft.entries : saved.entries,
  }
}

export function ruleInput(
  date: CalendarDate | undefined,
  working: boolean,
  repeat: string,
  until: CalendarDate | undefined,
): CalendarRule | 'start' | 'repeat' | 'end' | 'order' {
  if (!date || date.year === 0) return 'start'
  if (until?.year === 0) return 'end'
  const start = formatCalendarDate(date)
  const end = until && formatCalendarDate(until)
  if (!repeat && end === undefined) return { date: start, working }
  if (!/^\d{1,3}$/.test(repeat) || Number(repeat) < 1 || Number(repeat) > 366)
    return 'repeat'
  if (end !== undefined && end < start) return 'order'
  return {
    date: start,
    working,
    repeatEveryDays: Number(repeat),
    ...(end !== undefined && { untilDate: end }),
  }
}

export function monthRequest(calendar: CalendarInput, date: CalendarDate) {
  return {
    startDate: formatCalendarDate({ ...date, day: 1 }),
    endDate: formatCalendarDate({
      ...date,
      day: daysInMonth(date.year, date.month),
    }),
    calendar,
  }
}
