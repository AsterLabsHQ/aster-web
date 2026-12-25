import { usePrefersReducedMotion, type CalendarDate } from '@aster/ui'
import { useEffectEvent, useLayoutEffect, useState } from 'react'
import type { Days } from './days'
import type { createRevealTracker } from './reveal'
import type { TimelineProps } from './types'
import { createViewpoint } from './viewpoint'

type Tracker = ReturnType<typeof createRevealTracker>

// Which days are in view: today at first, and the same days when the scale changes.
export function useDayView({
  chart,
  rangeKey,
  days: { strip, axis, dayWidth, canvasWidth, viewportWidth, todayX },
  tracker,
  target,
}: {
  readonly chart: Pick<
    TimelineProps,
    'rangeId' | 'rangeStart' | 'scale' | 'startAtToday' | 'onShowToday'
  >
  readonly rangeKey: string
  readonly days: Days
  readonly tracker: Tracker
  // The active bar, which would scroll the view away again.
  readonly target: () => Parameters<Tracker['stay']>[0]
}) {
  const smooth = usePrefersReducedMotion() ? 'auto' : 'smooth'
  const [viewpoint] = useState(createViewpoint)
  const { scale, rangeStart: start } = chart
  const shown: {
    range: string
    start: CalendarDate
    dayWidth: number
    todayX: number | null
  } = { range: chart.rangeId ?? rangeKey, start, dayWidth, todayX }
  function scrollTo(offset: number, behavior: 'auto' | 'smooth') {
    const most = Math.max(0, canvasWidth - viewportWidth)
    const goal = Math.max(0, Math.min(most, Math.round(offset)))
    // The next scale can come before the event of this scroll.
    if (behavior === 'auto') axis.restorePosition({ offset: goal })
    else axis.axis.scrollToOffset(goal, behavior)
  }
  // Another scale goes on around the same days, another range starts over.
  const place = useEffectEvent(() => {
    const kept = viewpoint.follow(
      shown,
      axis.offsets.getSnapshot(),
      viewportWidth,
    )
    const asked = viewpoint.takeToday()
    if (kept !== undefined) {
      scrollTo(kept, 'auto')
      return
    }
    if (chart.startAtToday !== true && !asked) {
      if (!viewpoint.fresh()) scrollTo(0, 'auto')
      tracker.follow()
      return
    }
    // Most of the first view shows what comes next.
    scrollTo(todayX === null ? 0 : todayX - viewportWidth / 3, 'auto')
    tracker.stay(target())
  })
  const measured = viewportWidth > 0 && strip.node !== null
  useLayoutEffect(() => {
    if (measured) place()
    else viewpoint.forget()
  }, [measured, scale, shown.range, viewpoint])
  useLayoutEffect(() => {
    if (measured) viewpoint.keep(shown)
  })
  return {
    showToday: () => {
      if (todayX === null) {
        viewpoint.wantToday()
        chart.onShowToday?.()
      } else scrollTo(todayX - viewportWidth / 2, smooth)
    },
    // A bar that is wider than the view shows its start.
    center: ({
      x,
      width,
      center,
    }: Record<'x' | 'width' | 'center', number>) => {
      const goal = width >= viewportWidth ? x : center - viewportWidth / 2
      const most = Math.max(0, canvasWidth - viewportWidth)
      axis.axis.scrollToOffset(
        Math.max(0, Math.min(most, Math.round(goal))),
        smooth,
      )
    },
  }
}
