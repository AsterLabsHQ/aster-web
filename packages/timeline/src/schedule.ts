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
import { scaleDayWidth, type TimelineScale } from './scale'
import type {
  TimelineBar,
  TimelineProposal,
  TimelineRow,
  TimelineScheduleChange,
} from './types'

type Part = TimelineScheduleChange['part']
type Bar = Pick<TimelineBar, 'id' | 'start' | 'end' | 'milestone'>

function sameDates(a: DateInterval, b: DateInterval) {
  return (
    compareDates(a.start, b.start) === 0 && compareDates(a.end, b.end) === 0
  )
}

export function needsReview(
  change: TimelineScheduleChange,
  proposal: TimelineProposal,
) {
  const [bar] = proposal.bars
  return (
    proposal.bars.length !== 1 ||
    bar?.barId !== change.barId ||
    !sameDates(bar, change)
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
      if (loaded && (loaded.kind !== 'item' || loaded.bar.id !== barId))
        throw Error('TIMELINE_PROPOSAL_BAR')
    }
    if (dates.has(barId)) throw Error('TIMELINE_PROPOSAL_BAR')
    dates.set(barId, bar)
  }
  if (proposal.status === 'loading')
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
  bar: Bar,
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
  const part =
    bar.milestone === true
      ? 'bar'
      : compareDates(start, bar.start) === 0
        ? 'end'
        : compareDates(end, bar.end) === 0
          ? 'start'
          : 'bar'
  return {
    error: undefined,
    change: sameDates(bar, { start, end })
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

type Pointer = {
  readonly pointerId: number
  readonly x: number
  readonly y: number
  readonly offset: number
}
type Press = Pointer & {
  readonly bar: TimelineBar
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
      scale: TimelineScale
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
  const dx = event.x - state.x
  if (!state.draft && Math.hypot(dx, event.y - state.y) < 4)
    return { state: event.type === 'drop' ? null : state, change: undefined }
  const distance = dx + event.offset - state.offset
  const days =
    Math.sign(distance) *
    Math.round(Math.abs(distance) / scaleDayWidth(event.scale))
  const draft = draftSchedule(
    state.bar,
    state.part,
    days,
    event.calendar,
    event.rangeStart,
    event.rangeEnd,
  )
  if (event.type === 'drop')
    return {
      state: null,
      change: sameDates(state.bar, draft) ? undefined : draft,
    }
  return {
    state:
      state.draft && sameDates(state.draft, draft)
        ? state
        : { ...state, draft },
    change: undefined,
  }
}
