import type { WindowItem } from '@aster/grid'
import { TimelineLinks, type CalendarDate } from '@aster/ui'
import { memo, useMemo, useSyncExternalStore } from 'react'
import type { Preview } from './bar-layout'
import { setLaneY, setTimelineHeight, setTimelineWidth } from './geometry'
import { draftLine, type LinkLayout } from './link-layout'
import type { LinkSession } from './link-session'
import {
  drawDependency,
  selectDependencies,
  type indexDependencies,
} from './routing'
import { displayedDates } from './schedule'
import { useScheduleSnapshot, type ScheduleSession } from './schedule-session'
import type { TimelineEndpoint } from './types'

function shownEndpoint(
  endpoint: TimelineEndpoint,
  { proposed, draft }: Preview,
) {
  if (endpoint.row === undefined) return endpoint
  const dates = displayedDates(endpoint.barId, endpoint, proposed, draft)
  return dates === endpoint
    ? endpoint
    : { ...endpoint, start: dates.start, end: dates.end }
}

type DependencyLayerProps = {
  linkSession: LinkSession
  linkLayout: LinkLayout
  session: ScheduleSession | undefined
  proposed: Preview['proposed']
  dependencyIndex: ReturnType<typeof indexDependencies>
  windowStart: number
  windowEnd: number
  highlight: string | undefined
  positions: ReadonlyMap<number, WindowItem>
  origin: number
  height: number
  rangeStart: CalendarDate
  rangeEnd: CalendarDate
  dayWidth: number
  barHeight: number
  diamondSize: number
  canvasWidth: number
}

function routeLines({
  preview,
  dependencyIndex,
  windowStart,
  windowEnd,
  highlight,
  base,
  positions,
  origin,
  rangeStart,
  rangeEnd,
  dayWidth,
  barHeight,
  diamondSize,
}: Omit<
  DependencyLayerProps,
  | 'canvasWidth'
  | 'height'
  | 'session'
  | 'proposed'
  | 'linkSession'
  | 'linkLayout'
> & { preview: Preview; base: ReturnType<typeof selectDependencies> }) {
  const selected = selectDependencies(
    dependencyIndex,
    windowStart,
    windowEnd,
    highlight,
    base,
  )
  function row(i: number) {
    const item = positions.get(i)
    if (!item) throw Error('TIMELINE_DEPENDENCY_ROW')
    return { start: item.start - origin, size: item.size }
  }
  const layout = { rangeStart, rangeEnd, dayWidth, barHeight, diamondSize, row }
  function path(line: (typeof selected)[number]) {
    const highlighted =
      line.proposed === true ||
      line.from.barId === highlight ||
      line.to.barId === highlight
    return {
      id: line.id,
      proposed: line.proposed,
      critical: line.critical,
      violated: line.violated,
      highlighted,
      ...drawDependency(
        {
          ...line,
          from: shownEndpoint(line.from, preview),
          to: shownEndpoint(line.to, preview),
        },
        layout,
        highlighted,
      ),
    }
  }
  return selected.map(path)
}

export const DependencyLayer = memo(function DependencyLayer({
  linkSession,
  linkLayout,
  session,
  proposed,
  dependencyIndex,
  windowStart,
  windowEnd,
  highlight,
  positions,
  origin,
  height,
  rangeStart,
  rangeEnd,
  dayWidth,
  barHeight,
  diamondSize,
  canvasWidth,
}: DependencyLayerProps) {
  const base = useMemo(
    () =>
      selectDependencies(dependencyIndex, windowStart, windowEnd, undefined),
    [dependencyIndex, windowStart, windowEnd],
  )
  const linking = useSyncExternalStore(linkSession.subscribe, linkSession.read)
  const draft = useScheduleSnapshot(session).drag?.draft
  function calculateLines() {
    return routeLines({
      preview: { proposed, draft },
      dependencyIndex,
      windowStart,
      windowEnd,
      highlight,
      base,
      positions,
      origin,
      rangeStart,
      rangeEnd,
      dayWidth,
      barHeight,
      diamondSize,
    })
  }
  function layerRef(node: HTMLDivElement | null) {
    if (!node) return
    setTimelineWidth(node, canvasWidth)
    setTimelineHeight(node, height)
    setLaneY(node, origin)
  }
  return (
    <TimelineLinks
      draft={draftLine(linking, linkLayout, origin)}
      lines={calculateLines()}
      highlighting={highlight !== undefined}
      layerRef={layerRef}
    />
  )
})
