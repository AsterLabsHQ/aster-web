import type { Bounds } from './bulk'
import { corner, extendRange, resolveCursor, type RangeSource } from './range'
import { useRangeSelection } from './range-selection'
import type { GridView, SurfaceProps } from './use-grid'

// Where a person is in the grid, the cells chosen around it, and the ways to go somewhere else.
export function useCellCursor<Row>({
  props,
  grid,
  source,
  announce,
}: {
  readonly props: SurfaceProps<Row>
  readonly grid: GridView<Row>
  readonly source: RangeSource<Row>
  readonly announce: (message: string) => void
}) {
  const {
    activeColumn,
    activeRow,
    axis,
    cursor,
    dispatchNavigation,
    editSession,
    firstScrolling,
    horizontal,
    root,
  } = grid
  const { embedded } = props
  const anchor = { row: activeRow, column: activeColumn }
  function reveal(row: number, column: number) {
    if (row >= 0) axis.scrollToIndex(row)
    else axis.scrollToOffset(0)
    if (column >= firstScrolling)
      horizontal.axis.scrollToIndex(column - firstScrolling)
    else horizontal.axis.scrollToOffset(0)
  }
  const range = useRangeSelection(
    source,
    anchor,
    cursor.identity,
    props.rangeLabels,
    {
      table: root.node,
      header: grid.headerSize.height,
      height: embedded?.sharedVertical.visibleHeight ?? grid.visibleHeight,
      width: grid.viewport.width,
      pinnedWidth: grid.pinnedWidth,
      selectionWidth: grid.selectionWidth,
      pinned: grid.pinned,
      vertical: { view: grid.view, axis, offsets: grid.offsets },
      horizontal,
    },
    reveal,
    announce,
  )

  if (cursor.identity && editSession.status === 'idle') {
    const resolved = resolveCursor(
      source,
      { ...anchor, identity: cursor.identity },
      embedded !== undefined,
    )
    if (
      !resolved ||
      resolved.row !== activeRow ||
      resolved.column !== activeColumn
    )
      dispatchNavigation({ kind: 'cursor', cursor: resolved ?? anchor })
  }
  // The cell that a range starts from has to stay the same when rows move.
  function bindAnchor() {
    if (!cursor.identity)
      dispatchNavigation({
        kind: 'cursor',
        cursor: { ...anchor, identity: corner(source, anchor) },
      })
  }
  function goTo(row: number, column: number) {
    range.collapse()
    const identity = corner(source, { row, column })
    if (embedded) {
      dispatchNavigation({
        kind: 'cursor',
        cursor: { row: 0, column, identity },
      })
      embedded.onActiveRowChange(row)
    } else {
      dispatchNavigation({ kind: 'cursor', cursor: { row, column, identity } })
    }
  }

  function selectBounds({ top, bottom, left, right }: Bounds) {
    goTo(top, left)
    range.change(
      extendRange(
        source,
        { row: top, column: left },
        { row: bottom, column: right },
      ),
    )
    reveal(top, left)
  }

  function move(row: number, column: number) {
    range.interrupt()
    const to = row >= 0 && props.getRow(row)?.kind === 'group' ? 0 : column
    goTo(row, to)
    reveal(row, to)
  }
  function revealActive(row: number) {
    if (row >= 0) axis.scrollToIndex(row, 'auto')
    else axis.scrollToOffset(0)
    if (activeColumn >= firstScrolling)
      horizontal.axis.scrollToIndex(activeColumn - firstScrolling, 'auto')
  }

  return {
    anchor,
    range,
    reveal,
    revealActive,
    bindAnchor,
    goTo,
    move,
    selectBounds,
  }
}

export type CellCursor<Row> = ReturnType<typeof useCellCursor<Row>>
