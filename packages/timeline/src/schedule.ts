import {
  compareDates,
  dateFromDayNumber,
  dayNumber,
  parseDateRange,
  type CalendarDate,
  type DateRangeLabels,
  type WorkCalendar,
} from '@aster/ui'
import type { DateInterval } from './packing'
import type {
  TimelineBar,
  TimelineProposal,
  TimelineRow,
  TimelineScheduleChange,
} from './types'

type Part = TimelineScheduleChange['part']
type Bar = Pick<TimelineBar, 'id' | 'start' | 'end' | 'milestone'>
// Without dates for an item that gets its first ones.
export type PickedBar = Pick<TimelineBar, 'id' | 'milestone'> &
  Partial<DateInterval>

export function sameDates(a: DateInterval, b: DateInterval) {
  return (
    compareDates(a.start, b.start) === 0 && compareDates(a.end, b.end) === 0
  )
}

export function proposalDates(
  proposal: TimelineProposal | undefined,
  rowCount: number,
  getRow: (index: number) => TimelineRow | undefined,
): ReadonlyMap<string, DateInterval> {
  const dates = new Map<string, DateInterval>()
  if (!proposal) return dates
  for (const bar of proposal.bars) {
    const { row, barId } = bar
    if (row !== undefined) {
      if (!Number.isInteger(row) || row < 0 || row >= rowCount)
        throw Error('TIMELINE_PROPOSAL_ROW')
      const loaded = getRow(row)
      if (loaded && (loaded.kind !== 'item' || loaded.bar?.id !== barId))
        throw Error('TIMELINE_PROPOSAL_BAR')
    }
    if (dates.has(barId)) throw Error('TIMELINE_PROPOSAL_BAR')
    dates.set(barId, bar)
  }
  if (proposal.status === 'loading' && 'barId' in proposal.change)
    dates.set(proposal.change.barId, proposal.change)
  if (proposal.status === 'failed') dates.clear()
  return dates
}

export function displayedDates(
  id: string,
  original: DateInterval,
  proposed: ReadonlyMap<string, DateInterval>,
  draft: TimelineScheduleChange | undefined,
): DateInterval {
  return draft?.barId === id ? draft : (proposed.get(id) ?? original)
}

export function schedulePicker(
  bar: PickedBar,
  startText: string,
  endText: string,
  labels: Pick<DateRangeLabels, 'invalidDateText' | 'invalidOrderText'>,
): { error: string | undefined; change: TimelineScheduleChange | undefined } {
  const { start, end, error } = parseDateRange(
    startText,
    bar.milestone === true ? startText : endText,
    labels,
  )
  if (error !== undefined || !start || !end)
    return { error: error ?? labels.invalidDateText, change: undefined }
  if (!bar.start || !bar.end)
    return {
      error: undefined,
      change: { barId: bar.id, part: 'bar', start, end },
    }
  const before = { start: bar.start, end: bar.end }
  const part =
    bar.milestone === true
      ? 'bar'
      : compareDates(start, before.start) === 0
        ? 'end'
        : compareDates(end, before.end) === 0
          ? 'start'
          : 'bar'
  return {
    error: undefined,
    change: sameDates(before, { start, end })
      ? undefined
      : { barId: bar.id, part, start, end },
  }
}

function workingDay(
  calendar: WorkCalendar,
  from: number,
  to: number,
  direction: number,
  count = 1,
) {
  let remaining = count
  for (let day = from; direction * (to - day) >= 0; day += direction) {
    if (!calendar.isNonWorking(dateFromDayNumber(day)) && --remaining === 0)
      return day
  }
  return undefined
}

export function scheduleZones(
  bar: Bar,
  width: number,
  calendar: WorkCalendar,
  rangeStart: CalendarDate,
  rangeEnd: CalendarDate,
) {
  const resize =
    bar.milestone !== true &&
    width >= 28 &&
    workingDay(calendar, dayNumber(bar.start), dayNumber(bar.end), 1) !==
      undefined
  return {
    start: resize && compareDates(bar.start, rangeStart) >= 0,
    end: resize && compareDates(bar.end, rangeEnd) <= 0,
  }
}

export function draftSchedule(
  bar: Bar,
  part: Part,
  days: number,
  calendar: WorkCalendar,
  rangeStart: CalendarDate,
  rangeEnd: CalendarDate,
): TimelineScheduleChange {
  const milestone = bar.milestone === true
  const original = {
    barId: bar.id,
    part: milestone ? ('bar' as const) : part,
    start: bar.start,
    end: bar.end,
  }
  if (days === 0) return original
  const start = dayNumber(bar.start),
    end = dayNumber(bar.end)
  const min = dayNumber(rangeStart),
    max = dayNumber(rangeEnd)
  const direction = Math.sign(days)
  function snap(value: number, lower: number, upper: number) {
    if (lower > upper) return undefined
    const clamped = Math.min(upper, Math.max(lower, value))
    return (
      workingDay(calendar, clamped, direction > 0 ? upper : lower, direction) ??
      workingDay(calendar, clamped, direction > 0 ? lower : upper, -direction)
    )
  }
  if (milestone) {
    const day = snap(start + days, min, max)
    if (day === undefined) return original
    const date = dateFromDayNumber(day)
    return { ...original, start: date, end: date }
  }
  let duration = 0
  for (let day = start; day <= end; day++) {
    if (!calendar.isNonWorking(dateFromDayNumber(day))) duration++
  }
  if (duration === 0) {
    if (part !== 'bar' || max - min < end - start) return original
    const shift = Math.min(max - end, Math.max(min - start, days))
    return {
      ...original,
      start: dateFromDayNumber(start + shift),
      end: dateFromDayNumber(end + shift),
    }
  }
  if (part !== 'bar') {
    const edge =
      part === 'start'
        ? snap(start + days, min, Math.min(end, max))
        : snap(end + days, Math.max(start, min), max)
    if (edge === undefined) return original
    const date = dateFromDayNumber(edge)
    return part === 'start'
      ? { ...original, start: date }
      : { ...original, end: date }
  }
  let first = snap(start + days, min, max)
  if (first === undefined) return original
  let last = workingDay(calendar, first, max, 1, duration)
  if (last === undefined) {
    // At the right boundary, fit the whole working duration backwards.
    last = workingDay(calendar, max, min, -1)
    if (last === undefined) return original
    first = workingDay(calendar, last, min, -1, duration)
    if (first === undefined) return original
  }
  return {
    ...original,
    start: dateFromDayNumber(first),
    end: dateFromDayNumber(last),
  }
}

// The dates from the pressed day to the one below the pointer. The ends move in to working
// days, unless there are none.
function drawnSchedule(
  bar: Bar,
  days: number,
  calendar: WorkCalendar,
  rangeStart: CalendarDate,
  rangeEnd: CalendarDate,
): TimelineScheduleChange {
  const pressed = dayNumber(bar.start)
  const other = Math.min(
    dayNumber(rangeEnd),
    Math.max(dayNumber(rangeStart), pressed + days),
  )
  const first = Math.min(pressed, other)
  const last = Math.max(pressed, other)
  return {
    barId: bar.id,
    part: 'bar',
    start: dateFromDayNumber(workingDay(calendar, first, last, 1) ?? first),
    end: dateFromDayNumber(workingDay(calendar, last, first, -1) ?? last),
  }
}

type Pointer = {
  readonly pointerId: number
  readonly x: number
  readonly y: number
  readonly offset: number
}
type Press = Pointer & {
  // The pressed day, when a person draws the first dates of an item.
  readonly bar: Bar
  // How far the press was from the start of that day. Only while drawing.
  readonly grab?: number | undefined
  readonly row: number
  readonly resultKey: string
  readonly part: Part
}
export type ScheduleDrag =
  (Press & { readonly draft: TimelineScheduleChange | undefined }) | null
export type ScheduleDragEvent =
  | ({ type: 'press' } & Press)
  | { type: 'cancel' }
  | ({
      type: 'move' | 'drop'
      dayWidth: number
      calendar: WorkCalendar
      rangeStart: CalendarDate
      rangeEnd: CalendarDate
    } & Pointer)

export function scheduleDrag(
  state: ScheduleDrag,
  event: ScheduleDragEvent,
): { state: ScheduleDrag; change: TimelineScheduleChange | undefined } {
  if (event.type === 'cancel') return { state: null, change: undefined }
  if (event.type === 'press')
    return { state: state ?? { ...event, draft: undefined }, change: undefined }
  if (!state || state.pointerId !== event.pointerId)
    return { state, change: undefined }
  const { bar, grab } = state
  const dx = event.x - state.x
  // Nothing is drawn by a pointer that only slips to another row.
  const dy = grab === undefined ? event.y - state.y : 0
  if (!state.draft && Math.hypot(dx, dy) < 4)
    return { state: event.type === 'drop' ? null : state, change: undefined }
  const distance = dx + event.offset - state.offset
  const { dayWidth, calendar, rangeStart, rangeEnd } = event
  const draft =
    grab === undefined
      ? draftSchedule(
          bar,
          state.part,
          Math.sign(distance) * Math.round(Math.abs(distance) / dayWidth),
          calendar,
          rangeStart,
          rangeEnd,
        )
      : drawnSchedule(
          bar,
          Math.floor((grab + distance) / dayWidth),
          calendar,
          rangeStart,
          rangeEnd,
        )
  if (event.type === 'drop')
    return {
      state: null,
      change: grab === undefined && sameDates(bar, draft) ? undefined : draft,
    }
  return {
    state:
      state.draft && sameDates(state.draft, draft)
        ? state
        : { ...state, draft },
    change: undefined,
  }
}
