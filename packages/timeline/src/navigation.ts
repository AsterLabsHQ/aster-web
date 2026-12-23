import { dayNumber, type CalendarDate } from '@aster/ui'

export const horizontalOverscan = 4

export type NavigableBar = {
  readonly id: string
  readonly start: CalendarDate
  readonly end: CalendarDate
}

type BarCursor = {
  readonly row: number
  readonly barId: string
}

export type RowBarsState<T extends NavigableBar = NavigableBar> =
  | { readonly status: 'unloaded' }
  | { readonly status: 'empty' }
  | { readonly status: 'bars'; readonly bars: readonly T[] }

export type PendingTimelineMove = {
  readonly targetRow: number
  readonly direction: 1 | -1
  readonly targetMid: number
  readonly edge?: 'first' | 'last' | undefined
}

export type BoundPendingMove = {
  readonly resultKey: string
  readonly rangeKey: string
  readonly sourceRow: number
  readonly sourceBarId: string | undefined
  readonly targetBarId?: string | undefined
  readonly move: PendingTimelineMove
}

export type BoundPendingResolution =
  | { readonly kind: 'cancel' }
  | {
      readonly kind: 'restore'
      readonly row: number
      readonly barId: string | undefined
    }
  | { readonly kind: 'pending'; readonly pending: BoundPendingMove }
  | ({ readonly kind: 'focus' } & BarCursor)

export function resolveBoundPendingMove(
  bound: BoundPendingMove,
  resultKey: string,
  rangeKey: string,
  rowCount: number,
  getRowState: (row: number) => RowBarsState,
): BoundPendingResolution {
  if (
    bound.resultKey !== resultKey ||
    bound.rangeKey !== rangeKey ||
    rowCount <= 0
  )
    return { kind: 'cancel' }
  function restore(): BoundPendingResolution {
    const restoredRow =
      bound.sourceRow < 0 ? -1 : Math.min(rowCount - 1, bound.sourceRow)
    return {
      kind: 'restore',
      row: restoredRow,
      barId: restoredRow === bound.sourceRow ? bound.sourceBarId : undefined,
    }
  }
  const {
    targetBarId,
    move: { targetRow },
  } = bound
  if (targetBarId !== undefined) {
    if (!Number.isInteger(targetRow) || targetRow < 0 || targetRow >= rowCount)
      return restore()
    const target = getRowState(targetRow)
    if (target.status === 'unloaded') return { kind: 'pending', pending: bound }
    if (
      target.status === 'bars' &&
      target.bars.some((bar) => bar.id === targetBarId)
    )
      return { kind: 'focus', row: targetRow, barId: targetBarId }
    return restore()
  }
  const next = resolvePendingMove(bound.move, rowCount, getRowState)
  if (next === undefined || typeof next === 'string') return restore()
  if (next.kind === 'pending') {
    return {
      kind: 'pending',
      pending: { ...bound, move: next },
    }
  }
  return next
}

export type TimelineKey = {
  readonly key: string
  readonly ctrlKey?: boolean
}

export type TimelineAction =
  | ({ readonly kind: 'focus' } & BarCursor)
  | ({ readonly kind: 'pending' } & PendingTimelineMove)
  | 'open'
  | 'details'
  | 'close'

// Keep identical ordering to packIntervals: earliest start, then original input order.
export function sortBarsByTime<T extends NavigableBar>(
  bars: readonly T[],
): readonly T[] {
  return bars
    .map((bar, order) => ({
      bar,
      order,
      start: dayNumber(bar.start),
    }))
    .sort((a, b) => a.start - b.start || a.order - b.order)
    .map((entry) => entry.bar)
}

export function barMidpoint(bar: NavigableBar): number {
  return (dayNumber(bar.start) + dayNumber(bar.end)) / 2
}

export function findNearestBar<T extends NavigableBar>(
  bars: readonly T[],
  targetMid: number,
): T | undefined {
  const ordered = sortBarsByTime(bars)
  let best = ordered.at(0)
  if (best === undefined) return undefined
  let bestDistance = Math.abs(barMidpoint(best) - targetMid)
  for (const bar of ordered.slice(1)) {
    const distance = Math.abs(barMidpoint(bar) - targetMid)
    if (distance < bestDistance) {
      best = bar
      bestDistance = distance
    }
  }
  return best
}

function scanRows(
  rowCount: number,
  from: number,
  direction: 1 | -1,
  targetMid: number,
  edge: 'first' | 'last' | undefined,
  getRowState: (row: number) => RowBarsState,
): TimelineAction | undefined {
  for (let row = from; row >= 0 && row < rowCount; row += direction) {
    const state = getRowState(row)
    if (state.status === 'unloaded') {
      return { kind: 'pending', targetRow: row, direction, targetMid, edge }
    }
    if (state.status === 'bars' && state.bars.length > 0) {
      const ordered = sortBarsByTime(state.bars)
      const picked =
        edge === 'first'
          ? ordered.at(0)
          : edge === 'last'
            ? ordered.at(-1)
            : findNearestBar(ordered, targetMid)
      if (picked !== undefined) return { kind: 'focus', row, barId: picked.id }
    }
  }
  return undefined
}

export function resolvePendingMove(
  pending: PendingTimelineMove,
  rowCount: number,
  getRowState: (row: number) => RowBarsState,
): TimelineAction | undefined {
  if (rowCount <= 0) return undefined
  const clamped = Math.max(0, Math.min(rowCount - 1, pending.targetRow))
  return scanRows(
    rowCount,
    clamped,
    pending.direction,
    pending.targetMid,
    pending.edge,
    getRowState,
  )
}

export function revealHorizontalOffset(
  barX: number,
  barWidth: number,
  currentOffset: number,
  viewportWidth: number,
): number | null {
  if (viewportWidth <= 0) return null
  const barRight = barX + barWidth
  const viewRight = currentOffset + viewportWidth
  if (barX >= currentOffset && barRight <= viewRight) return null
  if (barX < currentOffset) return Math.max(0, barX)
  if (barWidth <= viewportWidth) return Math.max(0, barRight - viewportWidth)
  return Math.max(0, barX)
}

export function navigateTimeline(
  { key, ctrlKey = false }: TimelineKey,
  activeRow: number,
  activeBarId: string | undefined,
  rowCount: number,
  page: number,
  getRowState: (row: number) => RowBarsState,
): TimelineAction | undefined {
  if (key === 'Escape') return 'close'
  if (rowCount <= 0) return undefined

  const clampedRow = activeRow < 0 ? 0 : Math.min(rowCount - 1, activeRow)
  const currentState = getRowState(clampedRow)
  const rowBars =
    currentState.status === 'bars' ? sortBarsByTime(currentState.bars) : []
  const index =
    activeBarId === undefined
      ? -1
      : rowBars.findIndex((bar) => bar.id === activeBarId)
  const currentBar = index >= 0 ? rowBars.at(index) : rowBars.at(0)
  const currentMid =
    currentBar !== undefined
      ? barMidpoint(currentBar)
      : Number.NEGATIVE_INFINITY

  switch (key) {
    case 'Enter':
      return currentBar !== undefined ? 'open' : undefined
    case ' ':
      return currentBar !== undefined ? 'details' : undefined
    case 'ArrowLeft': {
      if (rowBars.length === 0) return undefined
      const next = rowBars.at(Math.max(0, (index < 0 ? 0 : index) - 1))
      return next === undefined
        ? undefined
        : { kind: 'focus', row: clampedRow, barId: next.id }
    }
    case 'ArrowRight': {
      if (rowBars.length === 0) return undefined
      const next = rowBars.at(
        Math.min(rowBars.length - 1, (index < 0 ? 0 : index) + 1),
      )
      return next === undefined
        ? undefined
        : { kind: 'focus', row: clampedRow, barId: next.id }
    }
    case 'Home': {
      if (ctrlKey) {
        return scanRows(
          rowCount,
          0,
          1,
          Number.NEGATIVE_INFINITY,
          'first',
          getRowState,
        )
      }
      const first = rowBars.at(0)
      return first === undefined
        ? undefined
        : { kind: 'focus', row: clampedRow, barId: first.id }
    }
    case 'End': {
      if (ctrlKey) {
        return scanRows(
          rowCount,
          rowCount - 1,
          -1,
          Number.POSITIVE_INFINITY,
          'last',
          getRowState,
        )
      }
      const last = rowBars.at(-1)
      return last === undefined
        ? undefined
        : { kind: 'focus', row: clampedRow, barId: last.id }
    }
    case 'ArrowUp':
      return scanRows(
        rowCount,
        clampedRow - 1,
        -1,
        currentMid,
        currentBar === undefined ? 'first' : undefined,
        getRowState,
      )
    case 'ArrowDown':
      return scanRows(
        rowCount,
        activeRow < 0 ? 0 : clampedRow + 1,
        1,
        currentMid,
        currentBar === undefined ? 'first' : undefined,
        getRowState,
      )
    case 'PageUp': {
      if (page <= 0) return undefined
      const target = Math.max(0, clampedRow - page)
      return (
        scanRows(
          rowCount,
          target,
          -1,
          currentMid,
          currentBar === undefined ? 'first' : undefined,
          getRowState,
        ) ??
        scanRows(
          rowCount,
          target,
          1,
          currentMid,
          currentBar === undefined ? 'first' : undefined,
          getRowState,
        )
      )
    }
    case 'PageDown': {
      if (page <= 0) return undefined
      const target = Math.min(rowCount - 1, clampedRow + page)
      return (
        scanRows(
          rowCount,
          target,
          1,
          currentMid,
          currentBar === undefined ? 'first' : undefined,
          getRowState,
        ) ??
        scanRows(
          rowCount,
          target,
          -1,
          currentMid,
          currentBar === undefined ? 'first' : undefined,
          getRowState,
        )
      )
    }
    default:
      return undefined
  }
}
