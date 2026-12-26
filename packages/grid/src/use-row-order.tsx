import { GridGrip, useEdgeScroll } from '@aster/ui'
import {
  useEffectEvent,
  useLayoutEffect,
  useState,
  type PointerEvent,
} from 'react'
import type { CellCursor } from './cell-cursor'
import {
  movingRow,
  placement,
  rowDrop,
  rowStep,
  type MovingRow,
  type RowAnchor,
} from './row-order'
import type { DisplayRow } from './types'
import type { GridView, SurfaceProps } from './use-grid'

function createPointer() {
  let active:
    | {
        from: MovingRow
        pointer: number
        origin: number
        dragged: boolean
        target?: RowAnchor | undefined
      }
    | undefined
  return {
    start(from: MovingRow, event: PointerEvent) {
      active = {
        from,
        pointer: event.pointerId,
        origin: event.clientY,
        dragged: false,
      }
    },
    read: () => active,
    track(event: PointerEvent) {
      if (active && Math.abs(event.clientY - active.origin) >= 4)
        active = { ...active, dragged: true }
      return active?.dragged === true && event.pointerType !== 'touch'
    },
    mark(next?: RowAnchor) {
      if (!active) return false
      const previous = active.target
      active = { ...active, target: next }
      return previous?.index !== next?.index || previous?.side !== next?.side
    },
    stop() {
      active = undefined
    },
  }
}

type Pending = {
  from: MovingRow
  target: RowAnchor
  column: number
  done: boolean
}

// A move is followed once, however often the rows change afterwards.
function createFollowed() {
  const seen = new WeakSet<Pending>()
  return (move: Pending) => {
    if (seen.has(move)) return false
    seen.add(move)
    return true
  }
}

export function useRowOrder<Row>(
  props: SurfaceProps<Row>,
  grid: GridView<Row>,
  cursor: CellCursor<Row>,
  announce: (message: string) => void,
) {
  const { ordering, resultKey, commands } = props
  const { root, activeRow, activeColumn, visibleHeight, offsets, axis, view } =
    grid
  const header = grid.headerSize.height
  const [pointer] = useState(createPointer)
  const [mark, setMark] = useState<RowAnchor>()
  const [menu, setMenu] = useState<MovingRow>()
  const [pending, setPending] = useState<Pending>()
  const [follow] = useState(createFollowed)
  const enabled =
    ordering?.onMove !== undefined && grid.editSession.status === 'idle'

  function scroll(_dx: number, dy: number, _x: number, y: number) {
    const drag = pointer.read()
    if (!drag || !enabled || visibleHeight <= 0) return false
    const offset = offsets.getSnapshot()
    const at = offset + Math.min(visibleHeight - 1, Math.max(0, y - header))
    const row = view.items.find((item) => item.start <= at && item.end > at)
    const target =
      row &&
      rowDrop(
        props,
        drag.from,
        row.index,
        at < (row.start + row.end) / 2 ? 'before' : 'after',
      )
    if (pointer.mark(target)) setMark(target)
    if (dy !== 0) axis.scrollToOffset(offset + dy)
    return true
  }
  const edge = useEdgeScroll(
    root.node,
    { left: 0, top: header, width: 0, height: visibleHeight },
    scroll,
  )
  function cancel() {
    pointer.stop()
    edge.stop()
    setMark(undefined)
  }
  const [shown, setShown] = useState({ resultKey, enabled })
  if (shown.resultKey !== resultKey || shown.enabled !== enabled) {
    setShown({ resultKey, enabled })
    setMark(undefined)
    setMenu(undefined)
    setPending(undefined)
  }
  const stop = useEffectEvent(() => {
    pointer.stop()
    edge.stop()
  })
  useLayoutEffect(() => {
    stop()
  }, [resultKey, enabled])

  // Follow the occurrence that moved, only if the person stayed on that row.
  useLayoutEffect(() => {
    if (pending?.done !== true || !follow(pending)) return
    const { from, column } = pending
    const moved = grid.data.find(
      ({ display }) =>
        display?.kind === 'item' &&
        display.id === from.id &&
        display.groupId === from.groupId,
    )
    if (
      !ordering ||
      !enabled ||
      moved?.display?.kind !== 'item' ||
      activeColumn !== column ||
      (activeRow !== from.index && activeRow !== moved.position.index)
    )
      return
    const index = moved.position.index
    cursor.move(index, column)
    if (index !== from.index && from.groupId === undefined)
      announce(
        ordering.labels.position(
          ordering.name(moved.display.row),
          index + 1,
          props.itemCount,
        ),
      )
  }, [
    pending,
    follow,
    grid.data,
    ordering,
    enabled,
    activeRow,
    activeColumn,
    props.itemCount,
    cursor,
    announce,
  ])

  const moving = pending?.done === false
  function submit(from: MovingRow, target: RowAnchor, column: number) {
    if (!enabled || moving) return
    setMenu(undefined)
    const request = { from, target, column, done: false }
    setPending(request)
    void ordering.onMove(from.selection, placement(target)).then(() => {
      setPending((current) =>
        current === request ? { ...request, done: true } : current,
      )
    })
  }
  function begin(index: number) {
    if (!enabled || moving || pointer.read()) return
    return movingRow(props, index, commands.selection())
  }
  function press(index: number, event: PointerEvent) {
    const from = begin(index)
    if (!from) return
    cursor.move(index, 0)
    root.focus(false)
    if (event.isTrusted) root.capture(event.pointerId)
    pointer.start(from, event)
  }
  function track(event: PointerEvent) {
    if (pointer.read()?.pointer !== event.pointerId) return
    if (pointer.track(event)) edge.move(event.clientX, event.clientY)
  }
  function end(event: PointerEvent) {
    const drag = pointer.read()
    if (!drag || drag.pointer !== event.pointerId) return
    if (
      event.type === 'lostpointercapture' &&
      event.target !== event.currentTarget
    )
      return
    if (event.type === 'pointerup') {
      track(event)
      if (!drag.dragged) setMenu(drag.from)
      else if (drag.target) submit(drag.from, drag.target, 0)
    }
    cancel()
  }
  function key(action: 'menu' | 'cancel' | -1 | 1) {
    if (action === 'cancel') {
      if (pointer.read()) cancel()
      return false
    }
    if (!ordering || grid.current?.kind !== 'item') return false
    if (ordering.sorted !== undefined) announce(ordering.sorted)
    const from = begin(activeRow)
    if (from) {
      if (action === 'menu') {
        cursor.move(activeRow, 0)
        setMenu(from)
      } else {
        const target = rowStep(props, from, action)
        if (target) submit(from, target, activeColumn)
      }
    }
    return true
  }
  function grip(index: number, display: DisplayRow<Row> | undefined) {
    if (!ordering || display?.kind !== 'item') return
    const open =
      menu?.index === index &&
      menu.id === display.id &&
      menu.groupId === display.groupId
    function command(step: -1 | 1) {
      if (!open) return
      const from = menu
      const target = rowStep(props, from, step)
      if (target)
        return () => {
          submit(from, target, 0)
        }
    }
    function toggle(next: boolean) {
      if (!next) setMenu(undefined)
      else if (enabled) {
        cursor.move(index, 0)
        setMenu(begin(index))
      }
    }
    return (
      <GridGrip
        gridRef={root.ref}
        label={ordering.labels.move(ordering.name(display.row))}
        sorted={ordering.sorted}
        up={ordering.labels.up}
        down={ordering.labels.down}
        open={open}
        onOpenChange={toggle}
        onPress={(event) => {
          press(index, event)
        }}
        onUp={command(-1)}
        onDown={command(1)}
      />
    )
  }
  return {
    grip,
    track,
    end,
    key,
    line: mark ?? (moving ? pending.target : undefined),
  }
}
