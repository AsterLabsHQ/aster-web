import { useObservedRef, useRect } from '@aster/grid'
import { useMemo } from 'react'
import type { MeasuredLaneMetrics } from './packing'
import type { TimelineMode, TimelineProps } from './types'

// The real sizes of what the chart draws, from one hidden sample of each. The theme and
// the density decide them, so no size stands in the code.
export function useMeasures({
  mode,
  rowKind,
  bulkHeight,
  loaded,
}: {
  readonly mode: TimelineMode
  readonly rowKind: TimelineProps['rowKind']
  // Room for the bar of the chosen rows, which would cover the last ones. 0: not known yet.
  readonly bulkHeight: number | undefined
  // The lanes show the load of the days.
  readonly loaded: boolean
}) {
  const scroll = useObservedRef<HTMLDivElement>()
  const viewport = useObservedRef<HTMLDivElement>()
  const header = useObservedRef<HTMLDivElement>()
  const tableHeader = useObservedRef<HTMLDivElement>()
  const row = useObservedRef<HTMLDivElement>()
  const group = useObservedRef<HTMLDivElement>()
  const bar = useObservedRef<HTMLDivElement>()
  const gap = useObservedRef<HTMLDivElement>()
  const pad = useObservedRef<HTMLDivElement>()
  const load = useObservedRef<HTMLDivElement>()
  const paneMin = useObservedRef<HTMLDivElement>()
  const divider = useObservedRef<HTMLDivElement>()
  const laneHeader = useObservedRef<HTMLDivElement>()
  const handle = useObservedRef<HTMLDivElement>()
  const diamond = useObservedRef<HTMLDivElement>()
  const area = useRect(scroll.node)
  const viewportWidth = useRect(viewport.node).width
  const headerHeight = useRect(header.node).height
  const tableHeaderHeight = useRect(tableHeader.node).height
  const rowHeight = useRect(row.node).height
  const groupHeight = useRect(group.node).height
  const barHeight = useRect(bar.node).height
  const barGap = useRect(gap.node).height
  const lanePadY = useRect(pad.node).height
  const loadHeight = useRect(load.node).height
  const footer = loaded ? loadHeight : 0
  const paneMinWidth = useRect(paneMin.node).width
  const dividerWidth = useRect(divider.node).width
  const laneHeaderHeight = useRect(laneHeader.node).height
  const handleSize = useRect(handle.node)
  const diamondSize = useRect(diamond.node).width
  const top = mode === 'table' ? tableHeaderHeight : headerHeight
  const lane: MeasuredLaneMetrics = useMemo(
    () => ({
      barHeight,
      gap: barGap,
      padY: lanePadY,
      minHeight: Math.max(rowHeight, laneHeaderHeight),
      footer,
    }),
    [barHeight, barGap, lanePadY, rowHeight, laneHeaderHeight, footer],
  )
  const ready =
    bulkHeight !== 0 &&
    area.height > 0 &&
    top > 0 &&
    rowHeight > 0 &&
    groupHeight > 0 &&
    barHeight > 0 &&
    (!loaded || footer > 0) &&
    (rowKind === 'item' || (barGap > 0 && lanePadY > 0 && laneHeaderHeight > 0))
  return {
    scroll,
    viewport,
    // Each sample goes where it has the size to measure.
    probes: {
      header: header.attach,
      tableHeader: tableHeader.attach,
      row: row.attach,
      group: group.attach,
      bar: bar.attach,
      gap: gap.attach,
      pad: pad.attach,
      load: load.attach,
      paneMin: paneMin.attach,
      divider: divider.attach,
      laneHeader: laneHeader.attach,
      handle: handle.attach,
      diamond: diamond.attach,
    },
    ready,
    // Rows of another height need other positions.
    key: [
      top,
      rowHeight,
      groupHeight,
      barHeight,
      barGap,
      lanePadY,
      laneHeaderHeight,
      footer,
    ].join('|'),
    width: area.width,
    visibleHeight: ready && area.height > top ? area.height - top : 0,
    viewportWidth,
    headerHeight: top,
    rowHeight,
    barHeight,
    lane,
    paneMinWidth,
    dividerWidth,
    handleSize,
    diamondSize,
  }
}
