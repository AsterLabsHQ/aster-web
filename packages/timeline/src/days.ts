import { useObservedRef, useWindow, type WindowItem } from '@aster/grid'
import { useCallback, useLayoutEffect, useMemo } from 'react'
import { setTimelineX } from './geometry'
import { horizontalOverscan } from './navigation'
import {
  generateTicks,
  nonWorkingSpans,
  stretchedDayWidth,
  todayLineX,
  totalTimelineWidth,
} from './scale'
import type { TimelineProps } from './types'

const noTicks: ReturnType<typeof generateTicks> = { upper: [], lower: [] }

// The days of the chart: how wide one is, and which of them are in view.
export function useDays({
  shown,
  dates: { scale, rangeStart, rangeEnd, today, calendar },
  rangeKey,
  viewport,
  viewportWidth: measuredWidth,
  handleSpace,
}: {
  // A table alone has no days.
  readonly shown: boolean
  readonly dates: Pick<
    TimelineProps,
    'scale' | 'rangeStart' | 'rangeEnd' | 'today' | 'calendar'
  >
  readonly rangeKey: string
  readonly viewport: HTMLElement | null
  readonly viewportWidth: number
  // Room for the handle of a link behind the last day.
  readonly handleSpace: number
}) {
  const strip = useObservedRef<HTMLDivElement>()
  const viewportWidth = shown ? measuredWidth : 0
  const dayWidth = stretchedDayWidth(
    scale,
    rangeStart,
    rangeEnd,
    viewportWidth - handleSpace,
  )
  const ticks = useMemo(
    () =>
      shown
        ? generateTicks(
            rangeStart,
            rangeEnd,
            scale,
            dayWidth,
            today,
            calendar.isNonWorking,
          )
        : noTicks,
    [shown, rangeStart, rangeEnd, scale, dayWidth, today, calendar],
  )
  const nonWorking = useMemo(
    () =>
      shown
        ? nonWorkingSpans(
            rangeStart,
            rangeEnd,
            scale,
            dayWidth,
            calendar.isNonWorking,
          )
        : [],
    [shown, rangeStart, rangeEnd, scale, dayWidth, calendar],
  )
  const timeWidth = shown
    ? totalTimelineWidth(rangeStart, rangeEnd, dayWidth)
    : 0
  const estimateTickWidth = useCallback(
    (index: number) => {
      const tick = ticks.lower.at(index)
      if (tick === undefined) throw RangeError('TIMELINE_TICK_INDEX')
      return tick.width
    },
    [ticks.lower],
  )
  function applyTimelineX(offset: number) {
    if (viewport) setTimelineX(viewport, -offset)
  }
  useLayoutEffect(() => {
    if (viewport) setTimelineX(viewport, 0)
  }, [viewport])
  const axis = useWindow(
    shown ? strip.node : null,
    shown ? ticks.lower.length : 0,
    -1,
    estimateTickWidth,
    horizontalOverscan,
    viewportWidth,
    true,
    [scale, rangeKey, ticks.lower.length, timeWidth].join('|'),
    shown ? applyTimelineX : undefined,
  )
  const { items } = axis.view
  const visibleSpan = useMemo(
    () => (shown && viewportWidth > 0 ? spanOf(items) : null),
    [shown, viewportWidth, items],
  )
  const visibleLower = useMemo(
    () =>
      visibleSpan === null
        ? []
        : items.flatMap(({ index }) => ticks.lower.at(index) ?? []),
    [visibleSpan, items, ticks.lower],
  )
  const visibleNonWorking = useMemo(
    () =>
      visibleSpan === null
        ? []
        : nonWorking.filter(
            ({ x, width }) =>
              x + width >= visibleSpan.start && x <= visibleSpan.end,
          ),
    [visibleSpan, nonWorking],
  )
  return {
    strip,
    axis,
    dayWidth,
    timeWidth,
    canvasWidth: shown ? Math.max(viewportWidth, timeWidth + handleSpace) : 0,
    viewportWidth,
    todayX: shown ? todayLineX(today, rangeStart, rangeEnd, dayWidth) : null,
    upperTicks: ticks.upper,
    visibleSpan,
    visibleLower,
    visibleNonWorking,
  }
}

function spanOf(items: readonly WindowItem[]) {
  const [first] = items
  const last = items.at(-1)
  return first && last ? { start: first.start, end: last.end } : null
}

export type Days = ReturnType<typeof useDays>
