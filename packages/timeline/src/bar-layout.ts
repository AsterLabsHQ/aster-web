import type { CalendarDate } from '@aster/ui'
import { sortBarsByTime } from './navigation'
import {
  crowdedBarClusters,
  laneRowHeight,
  packIntervals,
  type CrowdedCluster,
  type MeasuredLaneMetrics,
} from './packing'
import {
  barRect,
  clipIntervalToRange,
  milestoneRect,
  hitRegion,
  type BarGeometry,
  type HitGeometry,
  type TimelineScale,
} from './scale'
import { displayedDates, type proposalDates } from './schedule'
import type {
  TimelineBar,
  TimelineLaneRow,
  TimelineScheduleChange,
} from './types'

export type Preview = {
  proposed: ReturnType<typeof proposalDates>
  draft: TimelineScheduleChange | undefined
}
export function shownBar(
  bar: TimelineBar,
  proposed: Preview['proposed'],
  draft: Preview['draft'],
): TimelineBar {
  const dates = displayedDates(bar.id, bar, proposed, draft)
  return dates === bar ? bar : { ...bar, start: dates.start, end: dates.end }
}

export type LayoutBar = {
  readonly id: string
  readonly bar: TimelineBar
  readonly start: CalendarDate
  readonly end: CalendarDate
}

export type PositionedBar = {
  readonly id: string
  readonly bar: TimelineBar
  readonly start: CalendarDate
  readonly end: CalendarDate
  readonly colIndex: number
  readonly lane: number
  readonly paint: BarGeometry
  readonly hit: HitGeometry
  readonly hitX: number
  readonly hitWidth: number
  readonly milestone: boolean
}

export type MountedLaneLayout = {
  readonly kind: 'lane'
  readonly row: TimelineLaneRow
  readonly height: number
  readonly positioned: readonly PositionedBar[]
  readonly clustersByMember: ReadonlyMap<string, CrowdedCluster<PositionedBar>>
  readonly clustersByLead: ReadonlyMap<string, CrowdedCluster<PositionedBar>>
}

export function clipBarsForLayout(
  bars: readonly TimelineBar[],
  rangeStart: CalendarDate,
  rangeEnd: CalendarDate,
): readonly LayoutBar[] {
  const result: LayoutBar[] = []
  for (const bar of bars) {
    const clipped =
      bar.milestone === true
        ? clipIntervalToRange(bar.start, bar.start, rangeStart, rangeEnd)
        : clipIntervalToRange(bar.start, bar.end, rangeStart, rangeEnd)
    if (clipped !== null) {
      result.push({
        id: bar.id,
        bar,
        start: clipped.start,
        end: clipped.end,
      })
    }
  }
  return result
}

export function computeBarGeometry(
  bar: TimelineBar,
  rangeStart: CalendarDate,
  rangeEnd: CalendarDate,
  scale: TimelineScale,
): BarGeometry | null {
  if (bar.milestone === true)
    return milestoneRect(bar.start, rangeStart, rangeEnd, scale)
  return barRect(bar.start, bar.end, rangeStart, rangeEnd, scale)
}

export function layoutLane(
  row: TimelineLaneRow,
  rangeStart: CalendarDate,
  rangeEnd: CalendarDate,
  scale: TimelineScale,
  hitSpanWidth: number,
  laneMetrics: MeasuredLaneMetrics,
): MountedLaneLayout {
  const layoutBars = clipBarsForLayout(row.bars, rangeStart, rangeEnd)
  const packed = packIntervals(layoutBars)
  const colOrder = new Map(
    sortBarsByTime(layoutBars).map((entry, idx) => [entry.id, idx + 1]),
  )
  const positioned: PositionedBar[] = []
  const bySubLane = new Map<number, PositionedBar[]>()
  for (const entry of packed.items) {
    const paint = computeBarGeometry(
      entry.item.bar,
      rangeStart,
      rangeEnd,
      scale,
    )
    if (paint === null) continue
    const hit = hitRegion(paint, hitSpanWidth)
    const positionedEntry: PositionedBar = {
      id: entry.item.bar.id,
      bar: entry.item.bar,
      start: entry.item.start,
      end: entry.item.end,
      colIndex: colOrder.get(entry.item.bar.id) ?? 1,
      lane: entry.lane,
      paint,
      hit,
      hitX: hit.x,
      hitWidth: hit.width,
      milestone: entry.item.bar.milestone === true,
    }
    positioned.push(positionedEntry)
    const list = bySubLane.get(entry.lane) ?? []
    list.push(positionedEntry)
    bySubLane.set(entry.lane, list)
  }
  const clustersByMember = new Map<string, CrowdedCluster<PositionedBar>>()
  const clustersByLead = new Map<string, CrowdedCluster<PositionedBar>>()
  for (const laneItems of bySubLane.values()) {
    const { byMemberId, byLeadId } = crowdedBarClusters(laneItems)
    for (const [id, cluster] of byMemberId) clustersByMember.set(id, cluster)
    for (const [id, cluster] of byLeadId) clustersByLead.set(id, cluster)
  }
  return {
    kind: 'lane',
    row,
    height: laneRowHeight(packed.laneCount, laneMetrics),
    positioned,
    clustersByMember,
    clustersByLead,
  }
}
