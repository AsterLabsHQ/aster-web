import type { WindowItem } from '@aster/grid'
import type { TimelineLink } from '@aster/ui'
import type { LinkDrag, LinkBar } from './linking'
import { endpointBox, roundedPath, routeDependency } from './routing'
import { barRect, milestoneRect, hitRegion } from './scale'
import { itemBarY } from './packing'
import type { TimelineRow } from './types'

export type LinkLayout = Omit<Parameters<typeof endpointBox>[1], 'row'> & {
  items: readonly WindowItem[]
  canvasWidth: number
  handleOffset: number
}

export function linkHit(
  layout: LinkLayout,
  getRow: (row: number) => TimelineRow | undefined,
  x: number,
  y: number,
) {
  const { items, rangeStart, rangeEnd, dayWidth, barHeight, canvasWidth } =
    layout
  const item = items.find((entry) => entry.start <= y && y < entry.end)
  if (!item) return undefined
  const top = item.start + itemBarY(item.size, barHeight)
  if (y < top || y >= top + barHeight) return undefined
  const row = getRow(item.index)
  if (row?.kind !== 'item' || !row.bar) return undefined
  const { bar } = row
  const rect =
    bar.milestone === true
      ? milestoneRect(bar.start, rangeStart, rangeEnd, dayWidth)
      : barRect(bar.start, bar.end, rangeStart, rangeEnd, dayWidth)
  if (!rect) return undefined
  const hit = hitRegion(rect, canvasWidth)
  if (x < hit.x || x >= hit.x + hit.width) return undefined
  return { bar, row: item.index, ...hit }
}

function box({ bar, row }: LinkBar, layout: LinkLayout, origin: number) {
  const item = layout.items.find((entry) => entry.index === row)
  if (!item) return undefined
  return endpointBox(
    {
      row,
      barId: bar.id,
      start: bar.start,
      end: bar.end,
      milestone: bar.milestone,
    },
    { ...layout, row: () => ({ start: item.start - origin, size: item.size }) },
  )
}
export function draftLine(
  drag: LinkDrag,
  layout: LinkLayout,
  origin: number,
): TimelineLink | undefined {
  if (!drag) return undefined
  const from = box(drag.source, layout, origin)
  if (!from) return undefined
  const source = { ...from, right: from.right + layout.handleOffset }
  const target = drag.target && box(drag.target, layout, origin)
  const points = target
    ? routeDependency(source, target, drag.kind)
    : [
        { x: source.right, y: source.center },
        { x: drag.x, y: drag.y - origin },
      ]
  return {
    id: drag.source.bar.id,
    d: roundedPath(points, 2, !!target),
    start: 'none',
    end: target ? 'arrow' : 'none',
    highlighted: true,
    critical: false,
    violated: false,
  }
}
