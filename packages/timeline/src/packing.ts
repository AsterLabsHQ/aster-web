import { dayNumber, type CalendarDate, type TimelineBarTier } from '@aster/ui'

export type DateInterval = {
  readonly start: CalendarDate
  readonly end: CalendarDate
}

type PackedItem<T extends DateInterval> = {
  readonly item: T
  readonly lane: number
}

export type PackedLanes<T extends DateInterval> = {
  readonly items: readonly PackedItem<T>[]
  readonly laneCount: number
}

export type MeasuredLaneMetrics = {
  readonly barHeight: number
  readonly gap: number
  readonly padY: number
  readonly minHeight: number
  // What stands below the bars of every lane.
  readonly footer: number
}

// Greedy earliest-start interval partitioning achieves the exact minimum sub-lane count
// (equal to the maximum simultaneous overlap depth) and preserves input order for ties.
export function packIntervals<T extends DateInterval>(
  items: readonly T[],
): PackedLanes<T> {
  if (items.length === 0) return { items: [], laneCount: 0 }

  const decorated = items.map((item, order) => {
    const startDay = dayNumber(item.start)
    const endDay = dayNumber(item.end)
    if (endDay < startDay) throw new RangeError('TIMELINE_INVALID_INTERVAL')
    return { item, order, startDay, endDay }
  })

  decorated.sort((a, b) => a.startDay - b.startDay || a.order - b.order)

  const laneEnds = new Map<number, number>()
  const packed: PackedItem<T>[] = []

  for (const entry of decorated) {
    let assigned = -1
    for (let lane = 0; lane < laneEnds.size; lane++) {
      const lastEnd = laneEnds.get(lane)
      if (lastEnd !== undefined && lastEnd < entry.startDay) {
        assigned = lane
        laneEnds.set(lane, entry.endDay)
        break
      }
    }
    if (assigned === -1) {
      assigned = laneEnds.size
      laneEnds.set(assigned, entry.endDay)
    }
    packed.push({ item: entry.item, lane: assigned })
  }

  return { items: packed, laneCount: laneEnds.size }
}

// Sweep-line maximum overlap depth over inclusive calendar-day intervals.
export function maxOverlapDepth(items: readonly DateInterval[]): number {
  if (items.length === 0) return 0
  const events: { readonly day: number; readonly delta: 1 | -1 }[] = []
  for (const item of items) {
    const start = dayNumber(item.start)
    const end = dayNumber(item.end)
    if (end < start) throw new RangeError('TIMELINE_INVALID_INTERVAL')
    events.push({ day: start, delta: 1 }, { day: end + 1, delta: -1 })
  }
  // Process ends (-1) before starts (+1) on the same day because intervals are inclusive.
  events.sort((a, b) => a.day - b.day || a.delta - b.delta)
  let current = 0
  let peak = 0
  for (const event of events) {
    current += event.delta
    if (current > peak) peak = current
  }
  return peak
}

export function laneRowHeight(
  laneCount: number,
  metrics: MeasuredLaneMetrics,
): number {
  const count = Math.max(1, laneCount)
  const packed =
    metrics.padY * 2 + count * metrics.barHeight + (count - 1) * metrics.gap
  return Math.max(metrics.minHeight, packed) + metrics.footer
}

export function barSubLaneY(
  lane: number,
  metrics: MeasuredLaneMetrics,
): number {
  return metrics.padY + lane * (metrics.barHeight + metrics.gap)
}

export function itemBarY(rowHeight: number, barHeight: number): number {
  return Math.max(0, Math.floor((rowHeight - barHeight) / 2))
}

export type BarTierInput = {
  readonly width: number
  readonly barHeight: number
  readonly typeLabel?: string | undefined
  readonly nodeLabel?: string | undefined
  readonly hasCount: boolean
}

function estimateLabelPx(
  label: string | undefined,
  scaleFactor: number,
  capPx: number,
): number {
  if (label === undefined || label.length === 0) return 0
  return Math.min(
    Math.round(capPx * scaleFactor),
    Math.ceil(label.length * 10 * scaleFactor),
  )
}

export function barContentTier({
  width,
  barHeight,
  typeLabel,
  nodeLabel,
  hasCount,
}: BarTierInput): TimelineBarTier {
  const unit = Math.max(1, barHeight)
  const scaleFactor = unit / 24
  const edgeAndPad = Math.round(16 * scaleFactor)
  const gap = Math.round(6 * scaleFactor)
  const minTitle = Math.round(48 * scaleFactor)
  const tagSlot = Math.min(
    Math.round(96 * scaleFactor),
    Math.max(
      Math.round(36 * scaleFactor),
      estimateLabelPx(typeLabel, scaleFactor, 82) +
        Math.round(14 * scaleFactor),
    ),
  )
  const iconSlot = Math.round(16 * scaleFactor)
  const hasNode = nodeLabel !== undefined && nodeLabel.length > 0
  const nodeSlot = hasNode
    ? Math.min(
        Math.round(96 * scaleFactor),
        estimateLabelPx(nodeLabel, scaleFactor, 82) +
          Math.round(14 * scaleFactor),
      )
    : 0
  const countSlot = hasCount ? Math.round(28 * scaleFactor) : 0

  if (
    hasCount &&
    width >=
      edgeAndPad +
        tagSlot +
        gap +
        minTitle +
        (hasNode ? gap + nodeSlot : 0) +
        gap +
        countSlot
  )
    return 'full'
  if (
    hasNode &&
    width >= edgeAndPad + tagSlot + gap + minTitle + gap + nodeSlot
  )
    return 'no-count'
  if (width >= edgeAndPad + tagSlot + gap + minTitle) return 'tag-title'
  if (width >= edgeAndPad + iconSlot + gap + minTitle) return 'icon-title'
  if (width >= edgeAndPad + minTitle) return 'title-only'
  if (width >= 24) return 'empty-bar'
  return 'mark-only'
}

export type HitBoxItem = {
  readonly id: string
  readonly hitX: number
  readonly hitWidth: number
}

export type CrowdedCluster<T extends HitBoxItem> = {
  readonly id: string
  readonly leadId: string
  readonly x: number
  readonly width: number
  readonly members: readonly T[]
}

export function crowdedBarClusters<T extends HitBoxItem>(
  items: readonly T[],
): {
  readonly byMemberId: ReadonlyMap<string, CrowdedCluster<T>>
  readonly byLeadId: ReadonlyMap<string, CrowdedCluster<T>>
} {
  if (items.length < 2) return { byMemberId: new Map(), byLeadId: new Map() }

  const ordered = items
    .map((item, order) => ({ item, order }))
    .sort((a, b) => a.item.hitX - b.item.hitX || a.order - b.order)
    .map((entry) => entry.item)

  const byMemberId = new Map<string, CrowdedCluster<T>>()
  const byLeadId = new Map<string, CrowdedCluster<T>>()
  let group: T[] = []
  let groupStart = 0
  let groupEnd = Number.NEGATIVE_INFINITY

  function flush() {
    if (group.length >= 2) {
      const members = [...group]
      const lead = members[0]
      if (lead !== undefined) {
        const cluster: CrowdedCluster<T> = {
          id: lead.id,
          leadId: lead.id,
          x: groupStart,
          width: groupEnd - groupStart,
          members,
        }
        byLeadId.set(lead.id, cluster)
        for (const member of members) byMemberId.set(member.id, cluster)
      }
    }
    group = []
    groupEnd = Number.NEGATIVE_INFINITY
  }

  for (const item of ordered) {
    const start = item.hitX
    const end = item.hitX + item.hitWidth
    if (group.length === 0) {
      group.push(item)
      groupStart = start
      groupEnd = end
    } else if (start < groupEnd) {
      group.push(item)
      groupEnd = Math.max(groupEnd, end)
    } else {
      flush()
      group.push(item)
      groupStart = start
      groupEnd = end
    }
  }
  flush()
  return { byMemberId, byLeadId }
}
