import {
  overscan,
  useMountedRows,
  useWindow,
  windowRange,
  type GridHorizontalLayout,
  type GridSharedVertical,
  type WindowItem,
} from '@aster/grid'
import { formatCalendarDate, useDensity } from '@aster/ui'
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react'
import { layoutLane } from './bar-layout'
import { useCursor } from './cursor'
import { useDays } from './days'
import { useMeasures } from './measures'
import { findNearestBar, sortBarsByTime } from './navigation'
import { laneRowHeight } from './packing'
import { indexDependencies } from './routing'
import { barsState } from './row-bars'
import { proposalDates } from './schedule'
import { splitWidths } from './split-width'
import type { TimelineDependency, TimelineProps } from './types'

export const noRows: readonly WindowItem[] = []
const noLines: readonly TimelineDependency[] = []
function noGridRow() {
  return undefined
}

// The rows that lines go to need a place, also outside the view.
function rowsOf(dependencies: readonly TimelineDependency[] | undefined) {
  if (!dependencies) return undefined
  return new Set(
    dependencies
      .flatMap(({ from, to }) => [from.row, to.row])
      .filter((row) => row !== undefined),
  )
}

// What the chart shows now: its rows, its days, and where a person is.
export function useChart<Row>(
  props: TimelineProps<Row>,
  bulkHeight: number | undefined,
) {
  const {
    mode,
    rangeStart,
    rangeEnd,
    rowCount,
    resultKey,
    layoutRevision,
    split,
    rowKind,
    getRow,
  } = props
  const proposal = props.scheduling?.proposal
  const { proposed } = useMemo(
    () => ({
      proposed: proposalDates(proposal, rowCount, getRow),
      layoutRevision,
      resultKey,
    }),
    [proposal, rowCount, getRow, layoutRevision, resultKey],
  )
  const density = useDensity()
  const showsDays = mode !== 'table'
  const grid = props.rowKind === 'item' ? props.grid : undefined
  const measures = useMeasures({
    mode,
    rowKind,
    bulkHeight,
    loaded: props.rowKind === 'lane' && props.formatLoad !== undefined,
  })
  const { ready: measured, visibleHeight, rowHeight, lane } = measures
  const [collapsed, setCollapsed] = useState(false)
  const [tableLayout, setTableLayout] = useState<GridHorizontalLayout | null>(
    null,
  )
  const rangeKey =
    formatCalendarDate(rangeStart) + ':' + formatCalendarDate(rangeEnd)
  const cursor = useCursor({
    rowCount,
    resultKey,
    rangeKey,
    keepsRow: props.rowKind === 'item' && props.opened !== undefined,
    idOf: (row) =>
      row >= 0 && row < rowCount ? props.getRow(row)?.id : undefined,
  })
  const activeRow = cursor.row

  // One size for all rows that are not there. It must not ask for any of them.
  const estimateRowSize = useCallback(
    () => (rowKind === 'lane' ? laneRowHeight(1, lane) : rowHeight),
    [rowKind, lane, rowHeight],
  )
  const dependencies =
    props.dependencies ?? (props.scheduling?.links ? noLines : undefined)
  const index = useMemo(
    () =>
      dependencies
        ? {
            ...indexDependencies(dependencies, rowCount, getRow),
            resultKey,
            layoutRevision,
          }
        : undefined,
    [dependencies, rowCount, getRow, resultKey, layoutRevision],
  )
  const linkedRows = useMemo(() => rowsOf(dependencies), [dependencies])
  const rows = useWindow(
    measures.scroll.node,
    rowCount,
    // The row that a move waits for has to stay.
    cursor.pending && rowCount > 0
      ? Math.max(0, Math.min(rowCount - 1, cursor.pending.move.targetRow))
      : activeRow,
    estimateRowSize,
    overscan,
    visibleHeight,
    false,
    [resultKey, density, rowKind, measures.key, rangeKey].join('|'),
    undefined,
    linkedRows,
    bulkHeight,
  )
  const { axis, view, offsets } = rows
  // Other rows keep the sizes that are known, so the page stays where it is.
  useLayoutEffect(() => {
    axis.measureMounted()
  }, [axis, layoutRevision])
  const { start, end } =
    view.range === null
      ? { start: 0, end: 0 }
      : windowRange(view.range, rowCount)
  const reportRange = useEffectEvent((from: number, to: number) => {
    props.onRangeChange(from, to)
  })
  const fits = visibleHeight > 0 && view.totalSize <= visibleHeight
  const ready =
    visibleHeight > 0 &&
    view.count === rowCount &&
    (rowCount === 0 ||
      (view.range !== null && (!fits || view.range.startIndex === 0)))
  // Another result needs its first window, also when that has the same bounds.
  useEffect(() => {
    if (ready) reportRange(start, end)
  }, [start, end, ready, resultKey])
  const days = useDays({
    shown: showsDays,
    dates: props,
    rangeKey,
    viewport: measures.viewport.node,
    viewportWidth: measures.viewportWidth,
    handleSpace: props.scheduling?.links ? measures.handleSize.height : 0,
  })
  const { dayWidth, canvasWidth, timeWidth } = days
  const getLayout = useCallback(
    (index: number) => {
      const row = getRow(index)
      return row?.kind === 'lane'
        ? layoutLane(
            row,
            rangeStart,
            rangeEnd,
            dayWidth,
            Math.max(canvasWidth, timeWidth, 1),
            lane,
          )
        : row
    },
    [getRow, rangeStart, rangeEnd, dayWidth, canvasWidth, timeWidth, lane],
  )
  const mountedRows = useMountedRows(
    showsDays && measured ? view.items : noRows,
    rowCount,
    getLayout,
    resultKey,
    layoutRevision,
    activeRow,
  )
  const sharedGrid =
    mode === 'split' && !collapsed && measured ? grid : undefined
  const gridRows = useMountedRows(
    sharedGrid ? view.items : noRows,
    rowCount,
    sharedGrid?.getRow ?? noGridRow,
    resultKey,
    layoutRevision,
    sharedGrid ? activeRow : -1,
  )
  const activeLayout = mountedRows.get(activeRow)
  const activeSource =
    activeLayout?.kind === 'lane' ? activeLayout.row : activeLayout
  cursor.settle(activeSource, (id) => {
    const state = barsState(activeSource, rangeStart, rangeEnd, proposed)
    return state.status === 'bars' && state.bars.some((bar) => bar.id === id)
  })
  const { barId, midpoint } = cursor
  const activeBar = useMemo(() => {
    if (!showsDays) return undefined
    const state = barsState(activeSource, rangeStart, rangeEnd, proposed)
    if (state.status !== 'bars') return undefined
    const ordered = sortBarsByTime(state.bars)
    const chosen =
      ordered.find(({ id }) => id === barId) ??
      (midpoint === undefined ? ordered[0] : findNearestBar(ordered, midpoint))
    return chosen?.bar
  }, [showsDays, activeSource, rangeStart, rangeEnd, barId, midpoint, proposed])
  const sharedVertical: GridSharedVertical = useMemo(
    () => ({
      visibleHeight,
      offsets,
      view,
      measureElement: axis.measureElement,
      scrollToIndex: axis.scrollToIndex,
      scrollToOffset: axis.scrollToOffset,
      revealItemSubRange: axis.revealItemSubRange,
    }),
    [visibleHeight, view, axis, offsets],
  )
  return {
    proposed,
    index,
    linkedRows,
    start,
    end,
    showsDays,
    rangeKey,
    measures,
    cursor,
    rows,
    days,
    mountedRows,
    gridRows,
    activeSource,
    activeBar,
    collapsed,
    setCollapsed,
    tableLayout,
    setTableLayout,
    sharedVertical,
    pane: splitWidths(split, {
      gridMin: tableLayout?.minWidth ?? 0,
      total: measures.width,
      divider: measures.dividerWidth,
      chartMin: measures.paneMinWidth,
    }),
  }
}
