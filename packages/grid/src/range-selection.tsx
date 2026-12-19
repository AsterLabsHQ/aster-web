import {
  type useGridFocus,
  useEdgeScroll,
  useRangeAnnouncement,
} from '@aster/ui'
import {
  useCallback,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type PointerEvent,
} from 'react'
import { fillRange, pasteWindow } from './bulk'
import { copyCells } from './clipboard'
import {
  corner,
  extendRange,
  moveRange,
  rangeBand,
  type Band,
  resolveRange,
  type RangeSource,
  type CellRange,
  type Corner,
} from './range'
import type { Cell } from './navigation'
import type { GridCommonProps } from './types'
import type { WindowAxis, WindowOffsets, WindowSnapshot } from './window'

function createSelection() {
  let far: Corner | undefined
  const listeners = new Set<() => void>()
  let bands = new Map<number, Band>()
  function subscribe(listener: () => void) {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }
  function publish<Row>(
    source: RangeSource<Row>,
    range: CellRange | undefined,
    preview?: CellRange,
  ) {
    // A single fill source has no far corner until the fill is committed.
    const single = range?.rows === 1 && range.left === range.right
    far = range && !single ? corner(source, range.far) : undefined
    const next = new Map<number, Band>()
    if (range && (!single || preview)) {
      const area = preview ?? range
      for (let row = area.top; row <= area.bottom; row++) {
        const edges = rangeBand(source, area, row)
        if (!edges) continue
        const { top, bottom, left, right } = edges
        const handle = row === area.bottom
        const filling = row < range.top || row > range.bottom
        const previous = bands.get(row)
        next.set(
          row,
          previous?.left === left &&
            previous.right === right &&
            previous.top === top &&
            previous.bottom === bottom &&
            previous.handle === handle &&
            previous.filling === filling
            ? previous
            : { ...edges, handle, filling },
        )
      }
    }
    bands = next
    for (const listener of listeners) listener()
  }
  return {
    subscribe,
    publish,
    hasRange: () => bands.size !== 0,
    corner: () => far,
    band: (row: number) => bands.get(row),
  }
}

export function RangeRow({
  selection,
  row,
  children,
}: {
  selection: ReturnType<typeof createSelection>
  row: number
  children: (band: Band | undefined) => ReactNode
}) {
  const band = useSyncExternalStore(selection.subscribe, () =>
    selection.band(row),
  )
  return children(band)
}

type Axis = {
  view: WindowSnapshot
  axis: Pick<WindowAxis, 'scrollToOffset'>
  offsets: WindowOffsets
}
type Layout = {
  table: ReturnType<typeof useGridFocus>['node']
  header: number
  height: number
  width: number
  pinnedWidth: number
  selectionWidth: number
  pinned: readonly { width: number }[]
  vertical: Axis
  horizontal: Axis
}

export function useRangeSelection<Row>(
  source: RangeSource<Row>,
  anchor: Cell,
  identity: Corner | undefined,
  labels: GridCommonProps<Row>['rangeLabels'],
  layout: Layout,
  reveal: (row: number, column: number) => void,
  announce: (message: string) => void,
) {
  const [selection] = useState(createSelection)
  const { schedule, cancel } = useRangeAnnouncement(announce)
  const [pointer] = useState(() => {
    let drag: {
      original?: RangeSource<Row> | undefined
      fill?: CellRange | undefined
      preview?: CellRange | undefined
      pointer: number
      resultKey: string | undefined
    } | null = null
    let suppress = false
    return {
      read: () => drag,
      begin: (
        id: number,
        key: string | undefined,
        fill?: CellRange,
        original?: RangeSource<Row>,
      ) => {
        drag = { pointer: id, resultKey: key, fill, original }
      },
      preview: (preview: CellRange | undefined) => {
        if (drag) drag = { ...drag, preview }
      },
      end: () => {
        drag = null
      },
      suppress: (value: boolean) => {
        suppress = value
      },
      suppressed: () => suppress,
    }
  })
  function current() {
    return resolveRange(source, anchor, selection.corner())
  }
  const collapse = useCallback(() => {
    if (!selection.hasRange()) return false
    selection.publish(source, undefined)
    cancel()
    announce('')
    return true
  }, [selection, source, cancel, announce])
  function change(range: CellRange | undefined) {
    if (!range) {
      collapse()
      return
    }
    selection.publish(source, range)
    schedule(labels.selected(range.rows, range.right - range.left + 1))
  }

  function copy(cut: boolean) {
    const value = copyCells(source, anchor, current(), cut)
    if (value) {
      cancel()
      announce(labels.copied(value.count))
    }
    return value
  }

  function key(key: string, ctrl: boolean, page: number) {
    const range = moveRange(source, anchor, current(), key, ctrl, page)
    change(range)
    const cell = range?.far ?? anchor
    reveal(cell.row, cell.column)
  }

  const {
    header,
    height,
    width,
    pinnedWidth,
    selectionWidth,
    pinned,
    vertical,
    horizontal,
  } = layout
  function hitColumn(x: number) {
    let end = selectionWidth
    for (const [index, track] of pinned.entries()) {
      end += track.width
      if (x < end) return index + 1
    }
    const offset =
      horizontal.offsets.getSnapshot() + Math.min(width - 1, x) - pinnedWidth
    const item = horizontal.view.items.find(
      (item) => item.start <= offset && item.end > offset,
    )
    return item ? pinned.length + 1 + item.index : source.columns.length
  }
  function scroll(dx: number, dy: number, x: number, y: number) {
    const gesture = pointer.read()
    if (!gesture || gesture.resultKey !== source.resultKey) return false
    const offset = vertical.offsets.getSnapshot()
    const at = Math.min(
      vertical.view.totalSize - 1,
      offset + Math.max(0, Math.min(height - 1, y - header)),
    )
    const item = vertical.view.items.find(
      (item) => item.start <= at && item.end > at,
    )
    if (!item) return true
    if (gesture.fill) {
      const preview = fillRange(source, gesture.fill, item.index)
      if (preview?.far.row !== gesture.preview?.far.row) {
        pointer.preview(preview)
        selection.publish(source, gesture.fill, preview)
      }
      if (
        dy &&
        (preview?.far.row === item.index ||
          source.getRow(item.index)?.kind === 'group')
      )
        vertical.axis.scrollToOffset(offset + dy)
      return true
    }
    const target = { row: item.index, column: hitColumn(x) }
    if (
      !pointer.suppressed() &&
      target.row === anchor.row &&
      target.column === anchor.column
    )
      return true

    pointer.suppress(true)
    const range = extendRange(source, anchor, target)
    const far = range?.far ?? anchor
    const previous = current()?.far ?? anchor
    if (previous.row !== far.row || previous.column !== far.column)
      change(range)
    if (dx)
      horizontal.axis.scrollToOffset(horizontal.offsets.getSnapshot() + dx)
    if (
      dy &&
      (far.row === target.row || source.getRow(target.row)?.kind === 'group')
    )
      vertical.axis.scrollToOffset(offset + dy)
    return true
  }
  const { move: moveEdge, stop } = useEdgeScroll(
    layout.table,
    { left: pinnedWidth, top: header, width: width - pinnedWidth, height },
    scroll,
  )
  useLayoutEffect(() => {
    const far = selection.corner()
    const range =
      identity && far ? resolveRange(source, anchor, far) : undefined
    const gesture = pointer.read()
    if (gesture?.original && gesture.fill) {
      const area = gesture.preview ?? gesture.fill
      const { unchanged } = pasteWindow(gesture.original, area.top, area.left)
      if (!unchanged(source, area)) {
        pointer.end()
        stop()
      }
    }
    if (!identity || (far && !range)) {
      collapse()
      pointer.end()
      stop()
    } else if (range || gesture?.fill) {
      const drag = pointer.read()
      selection.publish(source, drag?.fill ?? range, drag?.preview)
    }
  }, [selection, source, anchor, identity, collapse, pointer, stop])

  function interrupt() {
    const gesture = pointer.read()
    if (!gesture) return
    if (gesture.fill) selection.publish(source, current())
    pointer.suppress(true)
    pointer.end()
    stop()
  }
  function beginFill(event: PointerEvent) {
    const range = current() ?? {
      far: anchor,
      top: anchor.row,
      bottom: anchor.row,
      left: anchor.column,
      right: anchor.column,
      rows: 1,
    }
    pointer.suppress(true)
    pointer.begin(event.pointerId, source.resultKey, range, source)
  }
  function press(event: PointerEvent, cell: Cell) {
    pointer.suppress(false)
    if (event.pointerType !== 'mouse' && event.pointerType !== 'pen')
      return false
    if (event.shiftKey && corner(source, anchor)) {
      pointer.suppress(true)
      const range = extendRange(source, anchor, cell)
      change(range)
      const far = range?.far ?? anchor
      reveal(far.row, far.column)
      return false
    }
    pointer.begin(event.pointerId, source.resultKey)
    return true
  }
  function move(event: PointerEvent) {
    if (pointer.read()?.pointer === event.pointerId)
      moveEdge(event.clientX, event.clientY)
  }
  function end(event: PointerEvent) {
    const gesture = pointer.read()
    if (gesture?.pointer !== event.pointerId) return
    pointer.end()
    stop()
    if (gesture.fill) {
      selection.publish(source, current())
      if (event.type === 'pointerup' && gesture.preview)
        return { range: gesture.fill, extended: gesture.preview }
    }
  }
  return {
    selection,
    beginFill,
    current,
    change,
    copy,
    collapse,
    key,
    press,
    move,
    end,
    interrupt,
    suppressed: pointer.suppressed,
  }
}
