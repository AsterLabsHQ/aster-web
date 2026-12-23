import { compareDates, type CalendarDate } from '@aster/ui'
import { itemBarY } from './packing'
import {
  barRect,
  milestoneRect,
  totalTimelineWidth,
  type TimelineScale,
} from './scale'
import type {
  TimelineDependency,
  TimelineDependencyKind,
  TimelineEndpoint,
  TimelineBar,
} from './types'

type Layout = {
  readonly rangeStart: CalendarDate
  readonly rangeEnd: CalendarDate
  readonly scale: TimelineScale
  readonly barHeight: number
  readonly diamondSize: number
  readonly row: (index: number) => {
    readonly start: number
    readonly size: number
  }
}
type Box = {
  readonly left: number
  readonly right: number
  readonly center: number
  readonly top: number
  readonly bottom: number
  readonly edge?: -1 | 1
}
type Point = { readonly x: number; readonly y: number }

export function endpointBox(
  endpoint: TimelineEndpoint,
  layout: Layout,
): Box | undefined {
  if (endpoint.row === undefined) return undefined
  const { start, end, milestone } = endpoint
  const { rangeStart, rangeEnd, scale, barHeight, diamondSize } = layout
  const { start: top, size } = layout.row(endpoint.row)
  const center = top + itemBarY(size, barHeight) + barHeight / 2
  const vertical = { top, bottom: top + size, center }
  const rect =
    milestone === true
      ? milestoneRect(start, rangeStart, rangeEnd, scale)
      : barRect(start, end, rangeStart, rangeEnd, scale)
  if (!rect) {
    const before = compareDates(start, rangeStart) < 0
    const x = before ? 0 : totalTimelineWidth(rangeStart, rangeEnd, scale)
    return { ...vertical, left: x, right: x, edge: before ? -1 : 1 }
  }
  const radius =
    milestone === true ? diamondSize * Math.SQRT1_2 : rect.width / 2
  return {
    ...vertical,
    left: rect.center - radius,
    right: rect.center + radius,
  }
}

const sourceLead = 8
const targetLead = 12
const stub = 16
// The marker projects six pixels past its reference point, overlapping the stroke by one.
const arrowProjection = 6

export function routeDependency(
  from: Box | undefined,
  to: Box | undefined,
  kind: TimelineDependencyKind,
): readonly Point[] {
  const source =
    from?.edge === undefined
      ? kind === 'start-to-finish'
        ? -1
        : 1
      : -from.edge
  const target =
    to?.edge === undefined ? (kind === 'finish-to-start' ? -1 : 1) : -to.edge
  if (!from && to) {
    const x = target === 1 ? to.right : to.left
    return [
      { x: x + target * stub, y: to.center },
      { x, y: to.center },
    ]
  }
  if (!from) return []
  const x = source === 1 ? from.right : from.left
  const y = from.center
  if (!to)
    return [
      { x, y },
      { x: x + source * stub, y },
    ]
  const end = target === 1 ? to.right : to.left
  const entry = end + target * targetLead
  const exit = x + source * sourceLead
  if (from.top !== to.top && (end - x) * source >= sourceLead + targetLead) {
    return [
      { x, y },
      { x: entry, y },
      { x: entry, y: to.center },
      { x: end, y: to.center },
    ]
  }
  // The divider occupies the final pixel of the upper row.
  const boundary = (from.top <= to.top ? from.bottom : from.top) - 0.5
  return [
    { x, y },
    { x: exit, y },
    { x: exit, y: boundary },
    { x: entry, y: boundary },
    { x: entry, y: to.center },
    { x: end, y: to.center },
  ]
}

// Round against the full route, then shorten just the last straight segment.
export function roundedPath(
  points: readonly Point[],
  strokeWidth: 1 | 2,
  arrow = false,
): string {
  const offset = strokeWidth === 1 ? 0.5 : 0
  const snap = (value: number) => Math.round(value - offset) + offset
  const first = points[0]
  const last = points.at(-1)
  if (!first || !last) return ''
  let d = 'M' + String(first.x) + ' ' + String(snap(first.y))
  let px = first.x
  let py = snap(first.y)
  for (let i = 1; i < points.length - 1; i++) {
    const point = points.at(i)
    const next = points.at(i + 1)
    if (!point || !next) break
    const x = snap(point.x)
    const y = snap(point.y)
    const nx = i === points.length - 2 ? next.x : snap(next.x)
    const ny = snap(next.y)
    const radius = Math.min(
      4,
      (Math.abs(px - x) + Math.abs(py - y)) / 2,
      (Math.abs(nx - x) + Math.abs(ny - y)) / 2,
    )
    d +=
      'L' +
      String(x + Math.sign(px - x) * radius) +
      ' ' +
      String(y + Math.sign(py - y) * radius)
    d +=
      'Q' +
      String(x) +
      ' ' +
      String(y) +
      ' ' +
      String(x + Math.sign(nx - x) * radius) +
      ' ' +
      String(y + Math.sign(ny - y) * radius)
    px = x
    py = y
  }
  const end = arrow ? last.x - Math.sign(last.x - px) * arrowProjection : last.x
  return d + 'L' + String(end) + ' ' + String(snap(last.y))
}

export function drawDependency(
  dependency: TimelineDependency,
  layout: Layout,
  highlighted: boolean,
) {
  const from = endpointBox(dependency.from, layout)
  const to = endpointBox(dependency.to, layout)
  const width = highlighted || dependency.critical ? 2 : 1
  function marker() {
    if (!to) return 'circle'
    if (to.edge !== undefined) return 'none'
    if (width === 2) return 'arrow'
    // Thin strokes sit on half pixels. Keep shared arrow tips on the same center as thick strokes.
    const below = Math.round(to.center - 0.5) === Math.round(to.center)
    const forward = dependency.kind === 'finish-to-start'
    return below === forward ? 'arrow-high' : 'arrow-low'
  }
  return {
    d: roundedPath(
      routeDependency(from, to, dependency.kind),
      width,
      to !== undefined && to.edge === undefined,
    ),
    start: from ? 'none' : 'circle',
    end: marker(),
  } as const
}

export function indexDependencies(
  dependencies: readonly TimelineDependency[],
  rowCount: number,
  getRow: (row: number) =>
    | { kind: 'lane' | 'group' }
    | {
        kind: 'item'
        bar?:
          Pick<TimelineBar, 'id' | 'start' | 'end' | 'milestone'> | undefined
      }
    | undefined,
) {
  const byBar = new Map<string, TimelineDependency[]>()
  const ids = new Set<string>()
  for (const line of dependencies) {
    if (ids.has(line.id)) throw Error('TIMELINE_DEPENDENCY_ID')
    ids.add(line.id)
    for (const endpoint of [line.from, line.to]) {
      const { barId, row } = endpoint
      if (row !== undefined) {
        if (!Number.isInteger(row) || row < 0 || row >= rowCount)
          throw Error('TIMELINE_DEPENDENCY_ROW')
        const loaded = getRow(row)
        if (
          loaded &&
          (loaded.kind !== 'item' ||
            loaded.bar?.id !== barId ||
            compareDates(loaded.bar.start, endpoint.start) !== 0 ||
            compareDates(loaded.bar.end, endpoint.end) !== 0 ||
            (loaded.bar.milestone === true) !== (endpoint.milestone === true))
        )
          throw Error('TIMELINE_DEPENDENCY_DATES')
      }
      const links = byBar.get(barId)
      if (!links) byBar.set(barId, [line])
      else if (links.at(-1) !== line) links.push(line)
    }
  }
  return { dependencies, byBar }
}

function visible(
  { from, to }: TimelineDependency,
  start: number,
  end: number,
  through: boolean,
) {
  const a = from.row
  const b = to.row
  return (
    (a !== undefined && a >= start && a < end) ||
    (b !== undefined && b >= start && b < end) ||
    (through &&
      a !== undefined &&
      b !== undefined &&
      Math.min(a, b) < start &&
      Math.max(a, b) >= end)
  )
}

function windowDependencies(
  lines: readonly TimelineDependency[],
  start: number,
  end: number,
) {
  const ordinary: TimelineDependency[] = []
  const critical: TimelineDependency[] = []
  const proposed: TimelineDependency[] = []
  for (const line of lines) {
    if (!visible(line, start, end, line.critical || line.proposed === true))
      continue
    if (line.proposed === true) proposed.push(line)
    else if (line.critical) critical.push(line)
    else ordinary.push(line)
  }
  return ordinary.concat(critical, proposed)
}

export function selectDependencies(
  index: ReturnType<typeof indexDependencies>,
  start: number,
  end: number,
  highlight: string | undefined,
  base?: readonly TimelineDependency[],
): readonly TimelineDependency[] {
  if (start >= end) return []
  const windowLines = base ?? windowDependencies(index.dependencies, start, end)
  if (highlight === undefined) return windowLines
  const adjacent = index.byBar.get(highlight)
  if (!adjacent) return windowLines
  return [
    ...windowLines.filter(
      (line) => line.from.barId !== highlight && line.to.barId !== highlight,
    ),
    ...adjacent.filter((line) => visible(line, start, end, true)),
  ]
}
