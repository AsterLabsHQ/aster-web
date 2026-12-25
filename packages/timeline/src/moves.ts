import { useEffect, useEffectEvent } from 'react'
import {
  clipBarsForLayout,
  computeBarGeometry,
  shownBar,
  type LayoutBar,
} from './bar-layout'
import {
  barMidpoint,
  resolveBoundPendingMove,
  type BoundPendingMove,
} from './navigation'
import { barSubLaneY, itemBarY, packIntervals } from './packing'
import { getRowBarsState } from './row-bars'
import { hitRegion } from './scale'
import type { ScheduleSession } from './schedule-session'
import type { TimelineBar, TimelineProps } from './types'
import type { useChart } from './use-chart'

type Chart = ReturnType<typeof useChart>

// How a person gets from bar to bar, and what comes into view with that.
export function createMoves<Row>({
  chart,
  proposed,
  rangeKey,
  measures,
  cursor,
  rows,
  days,
  mountedRows,
  activeBar,
  session,
}: Pick<
  Chart,
  | 'proposed'
  | 'rangeKey'
  | 'cursor'
  | 'rows'
  | 'days'
  | 'mountedRows'
  | 'activeBar'
> & {
  readonly chart: TimelineProps<Row>
  readonly measures: Pick<Chart['measures'], 'rowHeight' | 'barHeight' | 'lane'>
  readonly session: ScheduleSession
}) {
  const { rowCount, resultKey, rangeStart, rangeEnd } = chart
  function hasRow(row: number) {
    return row >= 0 && row < rowCount
  }
  // Where a bar stands in its row.
  function heightsOf(row: number, barId: string) {
    const { rowHeight, barHeight, lane } = measures
    if (barHeight <= 0 || rowHeight <= 0) return null
    function from(y: number) {
      return { start: y, end: y + barHeight }
    }
    if (chart.rowKind === 'item') return from(itemBarY(rowHeight, barHeight))
    const mounted = mountedRows.get(row)
    const entry =
      mounted?.kind === 'lane'
        ? mounted.positioned.find(({ bar }) => bar.id === barId)
        : undefined
    if (entry) return from(barSubLaneY(entry.lane, lane))
    const source = chart.getRow(row)
    if (!source) return null
    const found = packIntervals(
      clipBarsForLayout(source.bars, rangeStart, rangeEnd),
    ).items.find(({ item }) => item.bar.id === barId)
    return found ? from(barSubLaneY(found.lane, lane)) : null
  }
  function revealRow(row: number) {
    if (hasRow(row)) rows.axis.scrollToIndex(row, 'auto')
  }
  function revealHeights(row: number, barId: string) {
    if (!hasRow(row)) return
    const heights = heightsOf(row, barId)
    if (heights) rows.axis.revealItemSubRange(row, heights.start, heights.end)
    else revealRow(row)
  }
  function revealBar(row: number, bar: TimelineBar) {
    revealHeights(row, bar.id)
    if (days.viewportWidth <= 0) return
    const paint = computeBarGeometry(
      shownBar(bar, proposed, session.read().drag?.draft),
      rangeStart,
      rangeEnd,
      days.dayWidth,
    )
    if (paint === null) return
    const hit = hitRegion(paint, Math.max(days.canvasWidth, 1))
    days.axis.axis.revealRange(
      Math.min(paint.x, hit.x),
      Math.max(paint.x + paint.width, hit.x + hit.width),
    )
  }
  function revealActive() {
    if (activeBar) revealBar(cursor.row, activeBar)
    else revealRow(cursor.row)
  }
  function selectBar(row: number, bar: LayoutBar, reveal = false) {
    cursor.go(row, bar.id, barMidpoint(bar))
    if (reveal) revealBar(row, bar.bar)
  }
  function selectRow(row: number) {
    cursor.go(row)
  }
  // Goes where the keys lead.
  function goTo(row: number, barId: string | undefined) {
    const there = getRowBarsState(chart, row, proposed)
    const bar =
      there.status === 'bars'
        ? there.bars.find(({ id }) => id === barId)
        : undefined
    if (bar) {
      selectBar(row, bar, true)
      return
    }
    cursor.go(row, barId)
    rows.axis.scrollToIndex(row, 'auto')
  }
  // The row has to load before anybody can go to it.
  function waitFor(move: BoundPendingMove['move'], targetBarId?: string) {
    cursor.wait({
      resultKey,
      rangeKey,
      sourceRow: cursor.row,
      sourceBarId: activeBar?.id,
      targetBarId,
      move,
    })
    rows.axis.scrollToIndex(move.targetRow, 'auto')
  }
  // Back to where the move began, as far as that is still there.
  function giveUpMove({ sourceRow, sourceBarId }: BoundPendingMove) {
    const row = Math.min(rowCount - 1, Math.max(-1, sourceRow))
    cursor.go(row, row === sourceRow ? sourceBarId : undefined)
    revealRow(row)
  }
  return {
    hasRow,
    revealRow,
    revealHeights,
    revealBar,
    revealActive,
    selectBar,
    selectRow,
    goTo,
    waitFor,
    giveUp: giveUpMove,
  }
}

export function usePendingMove<Row>({
  chart,
  proposed,
  rangeKey,
  cursor,
  scrollTo,
  moves,
}: {
  readonly chart: TimelineProps<Row>
  readonly proposed: Chart['proposed']
  readonly rangeKey: string
  readonly cursor: Chart['cursor']
  readonly scrollTo: (row: number, align: 'auto') => void
  readonly moves: Pick<ReturnType<typeof createMoves>, 'goTo' | 'revealRow'>
}) {
  const { resultKey, layoutRevision, rowCount } = chart
  // The row that a move waits for can be here now.
  const resolvePending = useEffectEvent(() => {
    if (!cursor.pending) return
    const resolution = resolveBoundPendingMove(
      cursor.pending,
      resultKey,
      rangeKey,
      rowCount,
      (row) => getRowBarsState(chart, row, proposed),
    )
    switch (resolution.kind) {
      case 'cancel':
        cursor.wait(undefined)
        return
      case 'restore':
        cursor.go(resolution.row, resolution.barId)
        moves.revealRow(resolution.row)
        return
      case 'pending': {
        const { targetRow } = resolution.pending.move
        if (targetRow === cursor.pending.move.targetRow) return
        cursor.wait(resolution.pending)
        scrollTo(targetRow, 'auto')
        return
      }
      case 'focus':
        moves.goTo(resolution.row, resolution.barId)
    }
  })
  useEffect(() => {
    if (cursor.pending) resolvePending()
  }, [
    cursor.pending,
    resultKey,
    layoutRevision,
    rowCount,
    chart.getRow,
    rangeKey,
  ])
}
