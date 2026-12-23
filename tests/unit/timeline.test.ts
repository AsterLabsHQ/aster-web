import { describe, expect, it } from 'vitest'
import { horizontalWheelDelta } from '../../packages/ui/src/pan-bridge'
import {
  addDays,
  compareDates,
  dateFromDayNumber,
  dayNumber,
  dayOfWeek,
  daysInMonth,
  diffDays,
  formatCalendarDate,
  isLeapYear,
  isValidDate,
  isWeekend,
  parseCalendarDate,
  type CalendarDate,
} from '../../packages/ui/src'
import * as timelineEntry from '../../packages/timeline/src'
import {
  barMidpoint,
  findNearestBar,
  navigateTimeline,
  resolveBoundPendingMove,
  resolvePendingMove,
  revealHorizontalOffset,
  sortBarsByTime,
  type NavigableBar,
  type RowBarsState,
} from '../../packages/timeline/src/navigation'
import {
  barContentTier,
  barSubLaneY,
  crowdedBarClusters,
  itemBarY,
  laneRowHeight,
  maxOverlapDepth,
  packIntervals,
  type MeasuredLaneMetrics,
} from '../../packages/timeline/src/packing'
import {
  barRect,
  clipIntervalToRange,
  dateToX,
  generateTicks,
  hitRegion,
  milestoneRect,
  nonWorkingSpans,
  scaleDayWidth,
  stretchedDayWidth,
  scaleUnits,
  timelineScales,
  todayLineX,
  totalTimelineWidth,
  visibleUpperTickRect,
  xToDate,
} from '../../packages/timeline/src/scale'

const d = (year: number, month: number, day: number): CalendarDate => ({
  year,
  month,
  day,
})

function seeded(index: number, salt: number, limit: number): number {
  const seed = Math.imul(index + 1, 0x45d9f3b) ^ Math.imul(salt, 0x9e3779b1)
  const mixed = Math.imul(seed ^ (seed >>> 16), 0x45d9f3b)
  return ((mixed ^ (mixed >>> 16)) >>> 0) % limit
}

describe('plain calendar dates', () => {
  it('handles epoch, leap years and century boundaries without time zones', () => {
    expect(dayNumber(d(1970, 1, 1))).toBe(0)
    expect(dateFromDayNumber(0)).toEqual(d(1970, 1, 1))
    expect(isLeapYear(2000)).toBe(true)
    expect(isLeapYear(2024)).toBe(true)
    expect(isLeapYear(1900)).toBe(false)
    expect(isLeapYear(2100)).toBe(false)
    expect(daysInMonth(2024, 2)).toBe(29)
    expect(daysInMonth(2026, 2)).toBe(28)
    expect(addDays(d(2024, 2, 28), 1)).toEqual(d(2024, 2, 29))
    expect(addDays(d(2024, 2, 29), 1)).toEqual(d(2024, 3, 1))
    expect(addDays(d(2026, 2, 28), 1)).toEqual(d(2026, 3, 1))
    expect(addDays(d(2026, 12, 31), 1)).toEqual(d(2027, 1, 1))
    expect(diffDays(d(2026, 12, 10), d(2026, 12, 24))).toBe(14)
    expect(compareDates(d(2026, 12, 10), d(2026, 12, 24))).toBeLessThan(0)
  })

  it('computes exact weekdays and weekends', () => {
    // 2026-12-18 is Friday (5), Dec 19 Saturday (6), Dec 20 Sunday (0), Dec 21 Monday (1).
    expect(dayOfWeek(d(2026, 12, 18))).toBe(5)
    expect(dayOfWeek(d(2026, 12, 19))).toBe(6)
    expect(dayOfWeek(d(2026, 12, 20))).toBe(0)
    expect(dayOfWeek(d(2026, 12, 21))).toBe(1)
    expect(isWeekend(d(2026, 12, 18))).toBe(false)
    expect(isWeekend(d(2026, 12, 19))).toBe(true)
    expect(isWeekend(d(2026, 12, 20))).toBe(true)
  })

  it('round-trips every day across four full years including leap year', () => {
    const start = dayNumber(d(2024, 1, 1))
    const end = dayNumber(d(2027, 12, 31))
    expect(end - start + 1).toBe(1461)
    for (let serial = start; serial <= end; serial++) {
      const date = dateFromDayNumber(serial)
      expect(dayNumber(date)).toBe(serial)
      expect(parseCalendarDate(formatCalendarDate(date))).toEqual(date)
    }
  })

  it('exports calendar helpers from @aster/ui with no timeline re-export shim', () => {
    expect('addDays' in timelineEntry).toBe(false)
    expect('parseCalendarDate' in timelineEntry).toBe(false)
    expect('formatCalendarDate' in timelineEntry).toBe(false)
  })

  it('validates dates and rejects invalid calendar inputs', () => {
    expect(isValidDate(d(2026, 2, 29))).toBe(false)
    expect(isValidDate(d(2026, 13, 1))).toBe(false)
    expect(isValidDate(d(2026, 4, 31))).toBe(false)
    expect(() => dayNumber(d(2026, 2, 29))).toThrow(RangeError)
    expect(() => parseCalendarDate('2026-02-29')).toThrow(RangeError)
    expect(() => parseCalendarDate('invalid')).toThrow(RangeError)
  })
})

describe('scale conversion, clipping and two-tier header ticks', () => {
  const rangeStart = d(2026, 12, 1)
  const rangeEnd = d(2026, 12, 31)
  const samples = [
    d(2026, 11, 20),
    d(2026, 12, 1),
    d(2026, 12, 18),
    d(2026, 12, 31),
    d(2027, 1, 1),
    d(2027, 6, 15),
    d(2028, 2, 29),
  ]

  it('round-trips date <-> x identically for every scale step', () => {
    expect(timelineScales).toEqual([
      'day',
      'week',
      'month',
      'two-months',
      'quarter',
      'half-year',
      'year',
    ])
    let previousWidth = Number.POSITIVE_INFINITY
    for (const scale of timelineScales) {
      const width = scaleDayWidth(scale)
      expect(width).toBeGreaterThan(0)
      expect(width).toBeLessThan(previousWidth)
      previousWidth = width
      for (const date of samples) {
        const x = dateToX(date, rangeStart, width)
        expect(xToDate(x, rangeStart, width)).toEqual(date)
        expect(xToDate(x + width - 0.01, rangeStart, width)).toEqual(date)
      }
    }
  })

  it('clips intervals strictly against both range edges and omits out-of-range bars and milestones', () => {
    // Out-of-range bars before and after December produce null.
    expect(
      clipIntervalToRange(
        d(2026, 11, 1),
        d(2026, 11, 30),
        rangeStart,
        rangeEnd,
      ),
    ).toBeNull()
    expect(
      clipIntervalToRange(d(2027, 1, 1), d(2027, 1, 5), rangeStart, rangeEnd),
    ).toBeNull()
    expect(
      barRect(
        d(2026, 11, 10),
        d(2026, 11, 20),
        rangeStart,
        rangeEnd,
        scaleDayWidth('day'),
      ),
    ).toBeNull()
    expect(
      barRect(
        d(2027, 1, 2),
        d(2027, 1, 10),
        rangeStart,
        rangeEnd,
        scaleDayWidth('day'),
      ),
    ).toBeNull()

    // Bars crossing range edges clip precisely without expanding width.
    expect(
      barRect(
        d(2026, 11, 25),
        d(2026, 12, 3),
        rangeStart,
        rangeEnd,
        scaleDayWidth('day'),
      ),
    ).toEqual({ x: 0, width: 120, center: 60 })
    expect(
      barRect(
        d(2026, 12, 30),
        d(2027, 1, 4),
        rangeStart,
        rangeEnd,
        scaleDayWidth('day'),
      ),
    ).toEqual({ x: 29 * 40, width: 80, center: 29 * 40 + 40 })

    // Exact inclusive bar geometry at day scale and disjoint 1 px bars at year scale.
    expect(
      barRect(
        d(2026, 12, 10),
        d(2026, 12, 10),
        rangeStart,
        rangeEnd,
        scaleDayWidth('day'),
      ),
    ).toEqual({ x: 360, width: 40, center: 380 })
    expect(
      barRect(
        d(2026, 12, 10),
        d(2026, 12, 24),
        rangeStart,
        rangeEnd,
        scaleDayWidth('day'),
      ),
    ).toEqual({ x: 360, width: 600, center: 660 })
    const day10Year = barRect(
      d(2026, 12, 10),
      d(2026, 12, 10),
      rangeStart,
      rangeEnd,
      scaleDayWidth('year'),
    )
    const day11Year = barRect(
      d(2026, 12, 11),
      d(2026, 12, 11),
      rangeStart,
      rangeEnd,
      scaleDayWidth('year'),
    )
    expect(day10Year).toEqual({ x: 9, width: 1, center: 9.5 })
    expect(day11Year).toEqual({ x: 10, width: 1, center: 10.5 })

    // Milestones stay centered on their exact fractional day box and return null outside the range.
    expect(
      milestoneRect(
        d(2026, 11, 30),
        rangeStart,
        rangeEnd,
        scaleDayWidth('day'),
      ),
    ).toBeNull()
    expect(
      milestoneRect(d(2027, 1, 1), rangeStart, rangeEnd, scaleDayWidth('day')),
    ).toBeNull()
    expect(
      milestoneRect(
        d(2026, 12, 10),
        rangeStart,
        rangeEnd,
        scaleDayWidth('day'),
      ),
    ).toEqual({ x: 360, width: 40, center: 380 })
    const m20 = milestoneRect(
      d(2026, 12, 21),
      rangeStart,
      rangeEnd,
      scaleDayWidth('year'),
    )
    const m21 = milestoneRect(
      d(2026, 12, 22),
      rangeStart,
      rangeEnd,
      scaleDayWidth('year'),
    )
    expect(m20).toEqual({ x: 20, width: 1, center: 20.5 })
    expect(m21).toEqual({ x: 21, width: 1, center: 21.5 })
    // Separate hit regions center on the fractional date and clamp cleanly inside [0, totalWidth].
    if (!m20 || !m21) throw Error('Expected year milestones')
    expect(hitRegion(m20, 90)).toEqual({ x: 8.5, width: 24 })
    expect(hitRegion(m21, 90)).toEqual({ x: 9.5, width: 24 })
    const edgeMilestone = milestoneRect(
      d(2026, 12, 1),
      rangeStart,
      rangeEnd,
      scaleDayWidth('year'),
    )
    expect(edgeMilestone).toEqual({ x: 0, width: 1, center: 0.5 })
    if (!edgeMilestone) throw Error('Expected edge milestone')
    expect(hitRegion(edgeMilestone, 90)).toEqual({ x: 0, width: 24 })
    expect(hitRegion({ x: 89, width: 1, center: 89.5 }, 90)).toEqual({
      x: 66,
      width: 24,
    })
    // Narrow 20 px bar gets >= 3 px clearance on each side for active focus backing.
    expect(hitRegion({ x: 30, width: 20, center: 40 }, 90)).toEqual({
      x: 27,
      width: 26,
    })

    // Today line midpoint and out-of-range null check.
    expect(
      todayLineX(d(2026, 12, 18), rangeStart, rangeEnd, scaleDayWidth('day')),
    ).toBe(17 * 40 + 20)
    expect(
      todayLineX(d(2026, 11, 30), rangeStart, rangeEnd, scaleDayWidth('day')),
    ).toBeNull()
    expect(
      todayLineX(d(2027, 1, 1), rangeStart, rangeEnd, scaleDayWidth('day')),
    ).toBeNull()
  })

  it('clamps visible upper-tier tick fragments so period labels stay in view until displaced', () => {
    const tick = { x: 0, width: 1240 }
    expect(visibleUpperTickRect(tick, 0, 500)).toEqual({ x: 0, width: 1240 })
    expect(visibleUpperTickRect(tick, 400, 500)).toEqual({ x: 400, width: 840 })
    expect(visibleUpperTickRect(tick, 1200, 500)).toEqual({
      x: 1200,
      width: 40,
    })
    expect(visibleUpperTickRect(tick, 1240, 500)).toBeNull()
    expect(visibleUpperTickRect({ x: 1800, width: 400 }, 0, 500)).toBeNull()
  })

  it('generates contiguous, gap-free two-tier ticks summing to total width for every scale', () => {
    const start = d(2026, 11, 15)
    const end = d(2028, 2, 10)
    const today = d(2026, 12, 18)

    for (const scale of timelineScales) {
      // Also stretched to a view of an odd width.
      for (const width of [
        scaleDayWidth(scale),
        stretchedDayWidth(scale, start, end, 9973),
      ]) {
        const total = totalTimelineWidth(start, end, width)
        const { upper, lower } = generateTicks(
          start,
          end,
          scale,
          width,
          today,
          isWeekend,
        )
        const units = scaleUnits(scale)
        expect(upper.length).toBeGreaterThan(0)
        expect(lower.length).toBeGreaterThan(0)
        expect(upper.every((tick) => tick.unit === units.upper)).toBe(true)
        expect(lower.every((tick) => tick.unit === units.lower)).toBe(true)

        for (const tier of [upper, lower]) {
          let cursorX = 0
          let todayHits = 0
          for (const tick of tier) {
            expect(tick.x).toBe(cursorX)
            expect(tick.width).toBeGreaterThan(0)
            cursorX += tick.width
            if (tick.isToday) todayHits++
          }
          expect(cursorX).toBe(total)
          expect(todayHits).toBe(1)
        }
      }
    }
  })

  it('stretches a short range over the view and keeps the scale of a long one', () => {
    const end = d(2026, 12, 14)
    const width = stretchedDayWidth('day', rangeStart, end, 1000)
    expect(totalTimelineWidth(rangeStart, end, width)).toBe(1000)
    // The edges stand on whole pixels and meet.
    const first = barRect(rangeStart, d(2026, 12, 3), rangeStart, end, width)
    const next = barRect(d(2026, 12, 4), end, rangeStart, end, width)
    expect(first).toEqual({ x: 0, width: 214, center: 107 })
    expect(next).toEqual({ x: 214, width: 786, center: 607 })
    expect(stretchedDayWidth('week', rangeStart, rangeEnd, 600)).toBe(20)
    expect(stretchedDayWidth('day', rangeStart, end, 0)).toBe(40)
  })

  it('shades holidays but no plain weekends below 4 px a day', () => {
    const { lower } = generateTicks(
      d(2026, 12, 14),
      d(2026, 12, 27),
      'week',
      scaleDayWidth('week'),
      d(2026, 12, 18),
    )
    expect(lower).toHaveLength(2)
    expect(lower.at(0)?.start).toEqual(d(2026, 12, 14))
    expect(lower.at(0)?.end).toEqual(d(2026, 12, 20))
    expect(lower.at(1)?.start).toEqual(d(2026, 12, 21))
    expect(lower.at(1)?.end).toEqual(d(2026, 12, 27))

    // Custom calendar: weekends plus an isolated Wednesday holiday on 2026-12-23.
    const calendar = (date: CalendarDate) =>
      isWeekend(date) ||
      (date.year === 2026 && date.month === 12 && date.day === 23)
    const daySpans = nonWorkingSpans(
      d(2026, 12, 18),
      d(2026, 12, 27),
      'day',
      scaleDayWidth('day'),
      calendar,
    )
    expect(daySpans.map((span) => span.start.day)).toEqual([19, 20, 23, 26, 27])

    const spans = (
      scale: 'quarter' | 'half-year' | 'year',
      isNonWorking: (date: CalendarDate) => boolean,
      start = d(2026, 12, 20),
      end = d(2026, 12, 27),
    ) =>
      nonWorkingSpans(
        start,
        end,
        scale,
        scaleDayWidth(scale),
        isNonWorking,
      ).map((span) => ({
        start: span.start.day,
        end: span.end.day,
        x: span.x,
        width: span.width,
      }))
    const holiday = { start: 23, end: 23, x: 3, width: 1 }
    expect(spans('year', calendar)).toEqual([holiday])
    expect(spans('half-year', calendar)).toEqual([
      { ...holiday, x: 6, width: 2 },
    ])
    expect(spans('quarter', calendar)).toEqual([
      { start: 20, end: 20, x: 0, width: 4 },
      { ...holiday, x: 12, width: 4 },
      { start: 26, end: 27, x: 24, width: 8 },
    ])

    // Weekly days off come from the calendar, so a Friday and Saturday weekend works too.
    const fridaySaturday = (date: CalendarDate) =>
      [5, 6].includes(dayOfWeek(date))
    expect(spans('year', fridaySaturday)).toEqual([])

    // A holiday keeps the weekends it joins, over one week and over three.
    const closed =
      (from: CalendarDate, to: CalendarDate) => (date: CalendarDate) =>
        isWeekend(date) ||
        (compareDates(date, from) >= 0 && compareDates(date, to) <= 0)
    expect(
      spans(
        'year',
        closed(d(2026, 10, 1), d(2026, 10, 7)),
        d(2026, 9, 1),
        d(2026, 10, 31),
      ),
    ).toEqual([{ start: 1, end: 7, x: 30, width: 7 }])
    expect(
      spans(
        'year',
        closed(d(2026, 12, 7), d(2026, 12, 25)),
        d(2026, 12, 1),
        d(2026, 12, 31),
      ),
    ).toEqual([{ start: 5, end: 27, x: 4, width: 23 }])

    // One working Saturday does not turn the Saturdays around it into holidays.
    const makeUpSaturday = (date: CalendarDate) =>
      isWeekend(date) && compareDates(date, d(2026, 12, 19)) !== 0
    expect(
      spans('year', makeUpSaturday, d(2026, 12, 1), d(2026, 12, 31)),
    ).toEqual([])
  })
})

describe('interval packing, measured layout and bar density tiers', () => {
  it('handles empty, disjoint touching and single-day overlap intervals', () => {
    expect(packIntervals([])).toEqual({ items: [], laneCount: 0 })
    const touching = packIntervals([
      { id: 'a', start: d(2026, 12, 1), end: d(2026, 12, 3) },
      { id: 'b', start: d(2026, 12, 4), end: d(2026, 12, 6) },
    ])
    expect(touching.laneCount).toBe(1)
    expect(touching.items.map((x) => [x.item.id, x.lane])).toEqual([
      ['a', 0],
      ['b', 0],
    ])

    const sharedEdge = packIntervals([
      { id: 'a', start: d(2026, 12, 1), end: d(2026, 12, 3) },
      { id: 'b', start: d(2026, 12, 3), end: d(2026, 12, 6) },
    ])
    expect(sharedEdge.laneCount).toBe(2)
  })

  it('is deterministic and preserves input order for equal starts in both directions', () => {
    const longFirst = [
      { id: 'long', start: d(2026, 12, 10), end: d(2026, 12, 17) },
      { id: 'short', start: d(2026, 12, 10), end: d(2026, 12, 13) },
    ]
    const shortFirst = [
      { id: 'short', start: d(2026, 12, 10), end: d(2026, 12, 13) },
      { id: 'long', start: d(2026, 12, 10), end: d(2026, 12, 17) },
    ]
    expect(
      packIntervals(longFirst).items.map((entry) => [
        entry.item.id,
        entry.lane,
      ]),
    ).toEqual([
      ['long', 0],
      ['short', 1],
    ])
    expect(
      packIntervals(shortFirst).items.map((entry) => [
        entry.item.id,
        entry.lane,
      ]),
    ).toEqual([
      ['short', 0],
      ['long', 1],
    ])
    expect(sortBarsByTime(longFirst).map((b) => b.id)).toEqual([
      'long',
      'short',
    ])
    expect(sortBarsByTime(shortFirst).map((b) => b.id)).toEqual([
      'short',
      'long',
    ])
    // Equidistant midpoint (day 12.5 between long mid 13.5 and short mid 11.5): first input wins in both orders.
    const [firstBar, secondBar] = longFirst
    if (firstBar === undefined || secondBar === undefined)
      throw Error('Missing equal-start fixtures')
    const midpoint = (barMidpoint(firstBar) + barMidpoint(secondBar)) / 2
    expect(findNearestBar(longFirst, midpoint)?.id).toBe('long')
    expect(findNearestBar(shortFirst, midpoint)?.id).toBe('short')
  })

  it('achieves exact minimum sub-lanes (max clique depth) across 50 overlapping sets', () => {
    const base = d(2026, 12, 1)
    for (let trial = 0; trial < 50; trial++) {
      const count = 4 + (trial % 36)
      const intervals = Array.from({ length: count }, (_, i) => {
        const offset = seeded(trial * 100 + i, 1, 25)
        const duration = seeded(trial * 100 + i, 2, 10)
        return {
          id: 'b-' + String(i),
          start: addDays(base, offset),
          end: addDays(base, offset + duration),
        }
      })
      const packed = packIntervals(intervals)
      const minimum = maxOverlapDepth(intervals)
      expect(packed.laneCount).toBe(minimum)

      for (let lane = 0; lane < packed.laneCount; lane++) {
        const inLane = packed.items
          .filter((entry) => entry.lane === lane)
          .sort((a, b) => dayNumber(a.item.start) - dayNumber(b.item.start))
        for (let j = 1; j < inLane.length; j++) {
          const prev = inLane.at(j - 1)
          const curr = inLane.at(j)
          if (prev !== undefined && curr !== undefined) {
            expect(dayNumber(curr.item.start)).toBeGreaterThan(
              dayNumber(prev.item.end),
            )
          }
        }
      }
    }
  })

  it('derives lane heights and sub-lane Y offsets solely from measured metrics', () => {
    const comfortable: MeasuredLaneMetrics = {
      barHeight: 28,
      gap: 4,
      padY: 6,
      minHeight: 54,
    }
    const compact: MeasuredLaneMetrics = {
      barHeight: 24,
      gap: 4,
      padY: 4,
      minHeight: 52,
    }
    const scaled20px: MeasuredLaneMetrics = {
      barHeight: 35,
      gap: 5,
      padY: 8,
      minHeight: 68,
    }
    expect(laneRowHeight(0, comfortable)).toBe(54)
    expect(laneRowHeight(1, comfortable)).toBe(54)
    expect(laneRowHeight(2, comfortable)).toBe(72)
    expect(laneRowHeight(3, comfortable)).toBe(104)
    expect(laneRowHeight(1, compact)).toBe(52)
    expect(laneRowHeight(2, compact)).toBe(60)
    expect(barSubLaneY(0, comfortable)).toBe(6)
    expect(barSubLaneY(1, comfortable)).toBe(38)
    expect(barSubLaneY(1, compact)).toBe(32)
    // At 20 px root font, 3 stacked bars never overlap and fit inside laneRowHeight.
    const y0 = barSubLaneY(0, scaled20px)
    const y1 = barSubLaneY(1, scaled20px)
    const y2 = barSubLaneY(2, scaled20px)
    expect(y1 - (y0 + scaled20px.barHeight)).toBe(scaled20px.gap)
    expect(y2 - (y1 + scaled20px.barHeight)).toBe(scaled20px.gap)
    expect(y2 + scaled20px.barHeight + scaled20px.padY).toBe(
      laneRowHeight(3, scaled20px),
    )
    expect(itemBarY(40, 28)).toBe(6)
    expect(itemBarY(32, 24)).toBe(4)
  })

  it('progressively sheds secondary bar metadata while reserving a title minimum even with long nodes', () => {
    const longNode = 'W'.repeat(60)
    // Compact 24 px height, 60-W-char node: count drops before node, then tag -> icon -> title -> empty-bar -> mark.
    expect(
      barContentTier({
        width: 320,
        barHeight: 24,
        typeLabel: 'Requirement',
        nodeLabel: longNode,
        hasCount: true,
      }),
    ).toBe('full')
    expect(
      barContentTier({
        width: 280,
        barHeight: 24,
        typeLabel: 'Requirement',
        nodeLabel: longNode,
        hasCount: true,
      }),
    ).toBe('no-count')
    expect(
      barContentTier({
        width: 240,
        barHeight: 24,
        typeLabel: 'Requirement',
        nodeLabel: longNode,
        hasCount: true,
      }),
    ).toBe('tag-title')
    expect(
      barContentTier({
        width: 170,
        barHeight: 24,
        typeLabel: 'Requirement',
        nodeLabel: longNode,
        hasCount: true,
      }),
    ).toBe('tag-title')
    expect(
      barContentTier({
        width: 100,
        barHeight: 24,
        typeLabel: 'Requirement',
        nodeLabel: longNode,
        hasCount: true,
      }),
    ).toBe('icon-title')
    expect(
      barContentTier({
        width: 72,
        barHeight: 24,
        typeLabel: 'Requirement',
        nodeLabel: longNode,
        hasCount: true,
      }),
    ).toBe('title-only')
    expect(
      barContentTier({
        width: 32,
        barHeight: 24,
        typeLabel: 'Requirement',
        nodeLabel: longNode,
        hasCount: true,
      }),
    ).toBe('empty-bar')
    expect(
      barContentTier({
        width: 16,
        barHeight: 24,
        typeLabel: 'Requirement',
        nodeLabel: longNode,
        hasCount: true,
      }),
    ).toBe('mark-only')
  })

  it('clusters all intersecting hit regions including milestones and wider neighbors with one shared cluster object', () => {
    // At Year scale: milestones at days 20 and 21 (hit [8.5, 32.5] & [9.5, 33.5]) plus a 30 px neighbor at [28, 58].
    const items = [
      { id: 'm20', hitX: 8.5, hitWidth: 24 },
      { id: 'm21', hitX: 9.5, hitWidth: 24 },
      { id: 'wide', hitX: 28, hitWidth: 30 },
      { id: 'isolated', hitX: 120, hitWidth: 24 },
    ]
    const { byMemberId, byLeadId } = crowdedBarClusters(items)
    const cluster = byLeadId.get('m20')
    expect(cluster).toBeDefined()
    expect(cluster?.x).toBe(8.5)
    expect(cluster?.width).toBe(58 - 8.5)
    expect(cluster?.members.map((m) => m.id)).toEqual(['m20', 'm21', 'wide'])
    // Every member shares the exact same cluster object reference (O(N), not quadratic).
    expect(byMemberId.get('m20')).toBe(cluster)
    expect(byMemberId.get('m21')).toBe(cluster)
    expect(byMemberId.get('wide')).toBe(cluster)
    expect(byMemberId.has('isolated')).toBe(false)
    expect(byLeadId.size).toBe(1)
  })
})

describe('APG timeline keyboard navigation, unloaded moves and wheel bridge', () => {
  const rows: readonly (readonly NavigableBar[] | undefined)[] = [
    [
      { id: 'r0-b2', start: d(2026, 12, 18), end: d(2026, 12, 22) },
      { id: 'r0-b1', start: d(2026, 12, 10), end: d(2026, 12, 14) },
      { id: 'r0-b3', start: d(2026, 12, 25), end: d(2026, 12, 28) },
    ],
    [],
    [
      { id: 'r2-b1', start: d(2026, 12, 9), end: d(2026, 12, 12) },
      { id: 'r2-b2', start: d(2026, 12, 19), end: d(2026, 12, 21) },
    ],
    undefined,
    [{ id: 'r4-b1', start: d(2026, 12, 17), end: d(2026, 12, 20) }],
  ]
  const getState = (row: number): RowBarsState => {
    const entry = rows.at(row)
    if (entry === undefined) return { status: 'unloaded' }
    return entry.length > 0
      ? { status: 'bars', bars: entry }
      : { status: 'empty' }
  }

  it('moves Left/Right in time, skips known-empty rows, and opens/closes cards', () => {
    expect(
      navigateTimeline({ key: 'ArrowRight' }, 0, 'r0-b1', 5, 5, getState),
    ).toEqual({ kind: 'focus', row: 0, barId: 'r0-b2' })
    expect(
      navigateTimeline({ key: 'ArrowLeft' }, 0, 'r0-b2', 5, 5, getState),
    ).toEqual({ kind: 'focus', row: 0, barId: 'r0-b1' })
    // ArrowDown from r0-b2 skips known-empty row 1 and picks nearest bar r2-b2.
    expect(
      navigateTimeline({ key: 'ArrowDown' }, 0, 'r0-b2', 5, 5, getState),
    ).toEqual({ kind: 'focus', row: 2, barId: 'r2-b2' })
    expect(
      navigateTimeline({ key: 'ArrowUp' }, 2, 'r2-b1', 5, 5, getState),
    ).toEqual({ kind: 'focus', row: 0, barId: 'r0-b1' })
    expect(
      navigateTimeline({ key: 'End' }, 0, 'r0-b1', 5, 5, getState),
    ).toEqual({ kind: 'focus', row: 0, barId: 'r0-b3' })
    expect(
      navigateTimeline({ key: 'Home' }, 0, 'r0-b3', 5, 5, getState),
    ).toEqual({ kind: 'focus', row: 0, barId: 'r0-b1' })
    expect(
      navigateTimeline(
        { key: 'Home', ctrlKey: true },
        2,
        'r2-b2',
        5,
        5,
        getState,
      ),
    ).toEqual({ kind: 'focus', row: 0, barId: 'r0-b1' })
    expect(
      navigateTimeline(
        { key: 'End', ctrlKey: true },
        0,
        'r0-b1',
        5,
        5,
        getState,
      ),
    ).toEqual({ kind: 'focus', row: 4, barId: 'r4-b1' })
    expect(navigateTimeline({ key: 'Enter' }, 0, 'r0-b1', 5, 5, getState)).toBe(
      'open',
    )
    expect(
      navigateTimeline({ key: 'Escape' }, 0, 'r0-b1', 5, 5, getState),
    ).toBe('close')
  })

  it('produces a pending move on unloaded rows and resolves it once data arrives', () => {
    const action = navigateTimeline(
      { key: 'ArrowDown' },
      2,
      'r2-b2',
      5,
      5,
      getState,
    )
    expect(action).toEqual({
      kind: 'pending',
      targetRow: 3,
      direction: 1,
      targetMid: dayNumber(d(2026, 12, 20)),
      edge: undefined,
    })
    if (
      action === undefined ||
      action === 'open' ||
      action === 'details' ||
      action === 'close' ||
      action.kind !== 'pending'
    )
      throw Error('Expected pending action')

    // Once row 3 loads as known empty, resolving advances to row 4.
    const afterEmpty = resolvePendingMove(action, 5, (row) =>
      row === 3 ? { status: 'empty' } : getState(row),
    )
    expect(afterEmpty).toEqual({ kind: 'focus', row: 4, barId: 'r4-b1' })

    // Once row 3 loads with bars, resolving picks the bar nearest targetMid.
    const loadedRow3: readonly NavigableBar[] = [
      { id: 'r3-early', start: d(2026, 12, 2), end: d(2026, 12, 4) },
      { id: 'r3-near', start: d(2026, 12, 18), end: d(2026, 12, 22) },
    ]
    const afterBars = resolvePendingMove(action, 5, (row) =>
      row === 3 ? { status: 'bars', bars: loadedRow3 } : getState(row),
    )
    expect(afterBars).toEqual({ kind: 'focus', row: 3, barId: 'r3-near' })

    // Bound pending move cancels on resultKey or rangeKey change, and restores bounded source on exhaustion.
    const bound = {
      resultKey: 'res-1',
      rangeKey: '2026-12-01:2026-12-31',
      sourceRow: 2,
      sourceBarId: 'r2-b2',
      move: action,
    }
    expect(
      resolveBoundPendingMove(
        bound,
        'res-2',
        '2026-12-01:2026-12-31',
        5,
        getState,
      ),
    ).toEqual({ kind: 'cancel' })
    expect(
      resolveBoundPendingMove(
        bound,
        'res-1',
        '2027-01-01:2027-01-31',
        5,
        getState,
      ),
    ).toEqual({ kind: 'cancel' })
    expect(
      resolveBoundPendingMove(
        bound,
        'res-1',
        '2026-12-01:2026-12-31',
        5,
        () => ({
          status: 'empty',
        }),
      ),
    ).toEqual({ kind: 'restore', row: 2, barId: 'r2-b2' })
  })

  it('uses clipped visible layout dates for midpoint selection when bars cross the range boundary', () => {
    const decStart = d(2026, 12, 1)
    const decEnd = d(2026, 12, 31)
    const clippedFirst = clipIntervalToRange(
      d(2026, 11, 1),
      d(2026, 12, 5),
      decStart,
      decEnd,
    )
    const clippedSecond = clipIntervalToRange(
      d(2026, 12, 10),
      d(2026, 12, 10),
      decStart,
      decEnd,
    )
    if (!clippedFirst || !clippedSecond) throw Error('Expected clipped bars')
    // Clipped Nov 1–Dec 5 becomes Dec 1–Dec 5 (midpoint Dec 3), beating Dec 10 from Dec 3.
    const picked = findNearestBar(
      [
        { id: 'crossing', ...clippedFirst },
        { id: 'later', ...clippedSecond },
      ],
      dayNumber(d(2026, 12, 3)),
    )
    expect(picked?.id).toBe('crossing')
  })

  it('reveals offscreen bars strictly against live horizontal viewport bounds', () => {
    expect(revealHorizontalOffset(120, 80, 0, 400)).toBeNull()
    expect(revealHorizontalOffset(440, 40, 0, 400)).toBe(80)
    expect(revealHorizontalOffset(40, 80, 100, 400)).toBe(40)
    expect(revealHorizontalOffset(200, 600, 0, 400)).toBe(200)
  })

  it('normalizes horizontal wheel and Shift+wheel deltas without double application', () => {
    // Pixel mode horizontal pan.
    expect(
      horizontalWheelDelta({
        deltaX: 48,
        deltaY: 0,
        deltaMode: 0,
        shiftKey: false,
        ctrlKey: false,
        metaKey: false,
      }),
    ).toBe(48)
    // Line and page modes normalize to pixels.
    expect(
      horizontalWheelDelta({
        deltaX: 3,
        deltaY: 0,
        deltaMode: 1,
        shiftKey: false,
        ctrlKey: false,
        metaKey: false,
      }),
    ).toBe(48)
    expect(
      horizontalWheelDelta({
        deltaX: 1,
        deltaY: 0,
        deltaMode: 2,
        shiftKey: false,
        ctrlKey: false,
        metaKey: false,
      }),
    ).toBe(400)
    // Diagonal wheel forwards deltaX only.
    expect(
      horizontalWheelDelta({
        deltaX: 25,
        deltaY: 90,
        deltaMode: 0,
        shiftKey: false,
        ctrlKey: false,
        metaKey: false,
      }),
    ).toBe(25)
    // Shift+wheel converts deltaY when deltaX is 0, and does NOT double-apply when deltaX is non-zero.
    expect(
      horizontalWheelDelta({
        deltaX: 0,
        deltaY: 60,
        deltaMode: 0,
        shiftKey: true,
        ctrlKey: false,
        metaKey: false,
      }),
    ).toBe(60)
    expect(
      horizontalWheelDelta({
        deltaX: 60,
        deltaY: 60,
        deltaMode: 0,
        shiftKey: true,
        ctrlKey: false,
        metaKey: false,
      }),
    ).toBe(60)
    // Pure vertical wheel and ctrl/meta zoom gestures are ignored.
    expect(
      horizontalWheelDelta({
        deltaX: 0,
        deltaY: 80,
        deltaMode: 0,
        shiftKey: false,
        ctrlKey: false,
        metaKey: false,
      }),
    ).toBe(0)
    expect(
      horizontalWheelDelta({
        deltaX: 40,
        deltaY: 0,
        deltaMode: 0,
        shiftKey: false,
        ctrlKey: true,
        metaKey: false,
      }),
    ).toBe(0)
    expect(
      horizontalWheelDelta({
        deltaX: 0,
        deltaY: 40,
        deltaMode: 0,
        shiftKey: true,
        ctrlKey: false,
        metaKey: true,
      }),
    ).toBe(0)
  })
})
