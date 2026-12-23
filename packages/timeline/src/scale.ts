import {
  addDays,
  dayNumber,
  dayOfWeek,
  daysInMonth,
  diffDays,
  formatCalendarDate,
  type CalendarDate,
} from '@aster/ui'

export const timelineScales = [
  'day',
  'week',
  'month',
  'two-months',
  'quarter',
  'half-year',
  'year',
] as const

export type TimelineScale = (typeof timelineScales)[number]

export type TickUnit =
  'day' | 'week' | 'month' | 'quarter' | 'half-year' | 'year'

export type TimelineTick = {
  readonly key: string
  readonly unit: TickUnit
  readonly start: CalendarDate
  readonly end: CalendarDate
  readonly x: number
  readonly width: number
  readonly isToday: boolean
  readonly isNonWorking: boolean
}

export type TimelineSpan = {
  readonly key: string
  readonly start: CalendarDate
  readonly end: CalendarDate
  readonly x: number
  readonly width: number
}

export type BarGeometry = {
  readonly x: number
  readonly width: number
  readonly center: number
}

export type HitGeometry = {
  readonly x: number
  readonly width: number
}

export function scaleDayWidth(scale: TimelineScale): number {
  switch (scale) {
    case 'day':
      return 40
    case 'week':
      return 20
    case 'month':
      return 10
    case 'two-months':
      return 6
    case 'quarter':
      return 4
    case 'half-year':
      return 2
    case 'year':
      return 1
  }
}

export function scaleUnits(scale: TimelineScale): {
  readonly upper: TickUnit
  readonly lower: TickUnit
} {
  switch (scale) {
    case 'day':
      return { upper: 'month', lower: 'day' }
    case 'week':
      return { upper: 'month', lower: 'week' }
    case 'month':
      return { upper: 'quarter', lower: 'month' }
    case 'two-months':
      return { upper: 'year', lower: 'month' }
    case 'quarter':
      return { upper: 'year', lower: 'month' }
    case 'half-year':
      return { upper: 'year', lower: 'quarter' }
    case 'year':
      return { upper: 'year', lower: 'half-year' }
  }
}

// A stretched day can be a fraction of a pixel wide. Every edge stands on a whole one.
function position(days: number, dayWidth: number) {
  return Math.round(days * dayWidth)
}

// A short range fills the whole view instead of leaving its end empty.
export function stretchedDayWidth(
  scale: TimelineScale,
  rangeStart: CalendarDate,
  rangeEnd: CalendarDate,
  space: number,
) {
  const days = diffDays(rangeStart, rangeEnd) + 1
  if (days <= 0) throw new RangeError('TIMELINE_INVALID_RANGE')
  return Math.max(scaleDayWidth(scale), space / days)
}

export function dateToX(
  date: CalendarDate,
  origin: CalendarDate,
  dayWidth: number,
): number {
  return position(diffDays(origin, date), dayWidth)
}

export function xToDate(
  x: number,
  origin: CalendarDate,
  dayWidth: number,
): CalendarDate {
  return addDays(origin, Math.floor(x / dayWidth))
}

export function totalTimelineWidth(
  rangeStart: CalendarDate,
  rangeEnd: CalendarDate,
  dayWidth: number,
): number {
  const days = diffDays(rangeStart, rangeEnd) + 1
  if (days <= 0) throw new RangeError('TIMELINE_INVALID_RANGE')
  return position(days, dayWidth)
}

export function clipIntervalToRange(
  start: CalendarDate,
  end: CalendarDate,
  rangeStart: CalendarDate,
  rangeEnd: CalendarDate,
): { readonly start: CalendarDate; readonly end: CalendarDate } | null {
  const s = dayNumber(start)
  const e = dayNumber(end)
  if (e < s) throw new RangeError('TIMELINE_INVALID_INTERVAL')
  const rs = dayNumber(rangeStart)
  const re = dayNumber(rangeEnd)
  if (re < rs) throw new RangeError('TIMELINE_INVALID_RANGE')
  const cs = Math.max(s, rs)
  const ce = Math.min(e, re)
  if (ce < cs) return null
  return {
    start: cs === s ? start : rangeStart,
    end: ce === e ? end : rangeEnd,
  }
}

export function barRect(
  start: CalendarDate,
  end: CalendarDate,
  rangeStart: CalendarDate,
  rangeEnd: CalendarDate,
  dayWidth: number,
): BarGeometry | null {
  const clipped = clipIntervalToRange(start, end, rangeStart, rangeEnd)
  if (clipped === null) return null
  const left = position(diffDays(rangeStart, clipped.start), dayWidth)
  const width = position(diffDays(rangeStart, clipped.end) + 1, dayWidth) - left
  return { x: left, width, center: left + width / 2 }
}

export function milestoneRect(
  date: CalendarDate,
  rangeStart: CalendarDate,
  rangeEnd: CalendarDate,
  dayWidth: number,
): BarGeometry | null {
  const d = dayNumber(date)
  const rs = dayNumber(rangeStart)
  const re = dayNumber(rangeEnd)
  if (re < rs) throw new RangeError('TIMELINE_INVALID_RANGE')
  if (d < rs || d > re) return null
  const x = position(d - rs, dayWidth)
  const width = position(d - rs + 1, dayWidth) - x
  return { x, width, center: x + width / 2 }
}

export function hitRegion(
  paint: BarGeometry,
  totalWidth: number,
  minHit = 24,
): HitGeometry {
  if (paint.width >= minHit) return { x: paint.x, width: paint.width }
  const desiredWidth = Math.max(minHit, paint.width + 6)
  const hitWidth = Math.min(desiredWidth, Math.max(1, totalWidth))
  const rawX = paint.center - hitWidth / 2
  const maxX = Math.max(0, totalWidth - hitWidth)
  const x = Math.max(0, Math.min(maxX, rawX))
  return { x, width: hitWidth }
}

export function visibleUpperTickRect(
  tick: Pick<TimelineTick, 'x' | 'width'>,
  scrollOffset: number,
  viewportWidth: number,
): HitGeometry | null {
  const right = tick.x + tick.width
  const viewEnd = scrollOffset + viewportWidth
  if (viewportWidth <= 0 || right <= scrollOffset || tick.x >= viewEnd)
    return null
  const left = Math.max(tick.x, scrollOffset)
  const width = right - left
  if (width <= 0) return null
  return { x: left, width }
}

function periodBounds(
  date: CalendarDate,
  unit: TickUnit,
): { readonly start: CalendarDate; readonly end: CalendarDate } {
  switch (unit) {
    case 'day':
      return { start: date, end: date }
    case 'week': {
      // Monday-start weeks: Sunday (0) offsets by 6, Monday (1) by 0, ..., Saturday (6) by 5.
      const offset = (dayOfWeek(date) + 6) % 7
      const start = addDays(date, -offset)
      return { start, end: addDays(start, 6) }
    }
    case 'month':
      return {
        start: { year: date.year, month: date.month, day: 1 },
        end: {
          year: date.year,
          month: date.month,
          day: daysInMonth(date.year, date.month),
        },
      }
    case 'quarter': {
      const startMonth = Math.floor((date.month - 1) / 3) * 3 + 1
      const endMonth = startMonth + 2
      return {
        start: { year: date.year, month: startMonth, day: 1 },
        end: {
          year: date.year,
          month: endMonth,
          day: daysInMonth(date.year, endMonth),
        },
      }
    }
    case 'half-year': {
      const firstHalf = date.month <= 6
      const startMonth = firstHalf ? 1 : 7
      const endMonth = firstHalf ? 6 : 12
      return {
        start: { year: date.year, month: startMonth, day: 1 },
        end: {
          year: date.year,
          month: endMonth,
          day: daysInMonth(date.year, endMonth),
        },
      }
    }
    case 'year':
      return {
        start: { year: date.year, month: 1, day: 1 },
        end: { year: date.year, month: 12, day: 31 },
      }
  }
}

function buildTier(
  rangeStart: CalendarDate,
  rangeEnd: CalendarDate,
  dayWidth: number,
  unit: TickUnit,
  today: CalendarDate,
  isNonWorking?: (date: CalendarDate) => boolean,
): TimelineTick[] {
  const startSerial = dayNumber(rangeStart)
  const endSerial = dayNumber(rangeEnd)
  if (endSerial < startSerial) throw new RangeError('TIMELINE_INVALID_RANGE')
  const todaySerial = dayNumber(today)
  const ticks: TimelineTick[] = []
  let cursor = rangeStart

  while (dayNumber(cursor) <= endSerial) {
    const raw = periodBounds(cursor, unit)
    const clippedStart =
      dayNumber(raw.start) < startSerial ? rangeStart : raw.start
    const clippedEnd = dayNumber(raw.end) > endSerial ? rangeEnd : raw.end
    const cStart = dayNumber(clippedStart)
    const cEnd = dayNumber(clippedEnd)
    ticks.push({
      key: unit + ':' + formatCalendarDate(clippedStart),
      unit,
      start: clippedStart,
      end: clippedEnd,
      x: position(cStart - startSerial, dayWidth),
      width:
        position(cEnd - startSerial + 1, dayWidth) -
        position(cStart - startSerial, dayWidth),
      isToday: todaySerial >= cStart && todaySerial <= cEnd,
      isNonWorking:
        unit === 'day' && isNonWorking !== undefined
          ? isNonWorking(clippedStart)
          : false,
    })
    cursor = addDays(clippedEnd, 1)
  }
  return ticks
}

export function generateTicks(
  rangeStart: CalendarDate,
  rangeEnd: CalendarDate,
  scale: TimelineScale,
  dayWidth: number,
  today: CalendarDate,
  isNonWorking?: (date: CalendarDate) => boolean,
): {
  readonly upper: readonly TimelineTick[]
  readonly lower: readonly TimelineTick[]
} {
  const { upper, lower } = scaleUnits(scale)
  return {
    upper: buildTier(rangeStart, rangeEnd, dayWidth, upper, today),
    lower: buildTier(
      rangeStart,
      rangeEnd,
      dayWidth,
      lower,
      today,
      isNonWorking,
    ),
  }
}

// A weekly day off repeats in the weeks around it. A holiday does not.
function isWeeklyDayOff(
  date: CalendarDate,
  isNonWorking: (date: CalendarDate) => boolean,
) {
  let repeats = 0
  for (let week = -4; week <= 4; week++)
    if (week !== 0 && isNonWorking(addDays(date, week * 7))) repeats++
  return repeats > 4
}

export function nonWorkingSpans(
  rangeStart: CalendarDate,
  rangeEnd: CalendarDate,
  scale: TimelineScale,
  dayWidth: number,
  isNonWorking: (date: CalendarDate) => boolean,
): readonly TimelineSpan[] {
  const startSerial = dayNumber(rangeStart)
  const endSerial = dayNumber(rangeEnd)
  if (endSerial < startSerial) throw new RangeError('TIMELINE_INVALID_RANGE')
  const mergeAdjacent = scale !== 'day'
  // Below 4 px a day, weekends turn into a barcode that hides the holidays.
  const weeklyShading = dayWidth >= 4
  const spans: TimelineSpan[] = []
  let spanStart: CalendarDate | null = null
  let spanStartSerial = 0
  let spanEnd: CalendarDate | null = null
  let spanEndSerial = 0
  let spanVisible = false

  function flush() {
    if (spanStart === null || spanEnd === null) return
    const x = position(spanStartSerial - startSerial, dayWidth)
    const width = position(spanEndSerial - startSerial + 1, dayWidth) - x
    if (width > 0 && spanVisible) {
      spans.push({
        key: 'nw:' + formatCalendarDate(spanStart),
        start: spanStart,
        end: spanEnd,
        x,
        width,
      })
    }
    spanStart = null
    spanEnd = null
    spanVisible = false
  }

  for (let serial = startSerial; serial <= endSerial; serial++) {
    const date = addDays(rangeStart, serial - startSerial)
    if (isNonWorking(date)) {
      if (spanStart === null) {
        spanStart = date
        spanStartSerial = serial
        spanEnd = date
        spanEndSerial = serial
      } else if (mergeAdjacent) {
        spanEnd = date
        spanEndSerial = serial
      } else {
        flush()
        spanStart = date
        spanStartSerial = serial
        spanEnd = date
        spanEndSerial = serial
      }
      spanVisible ||= weeklyShading || !isWeeklyDayOff(date, isNonWorking)
    } else {
      flush()
    }
  }
  flush()
  return spans
}

export function todayLineX(
  today: CalendarDate,
  rangeStart: CalendarDate,
  rangeEnd: CalendarDate,
  dayWidth: number,
): number | null {
  const startSerial = dayNumber(rangeStart)
  const endSerial = dayNumber(rangeEnd)
  const todaySerial = dayNumber(today)
  if (todaySerial < startSerial || todaySerial > endSerial) return null
  return (
    position(todaySerial - startSerial, dayWidth) + Math.floor(dayWidth / 2)
  )
}
