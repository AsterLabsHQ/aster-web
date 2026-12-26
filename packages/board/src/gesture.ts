import type { BoardGesture } from '@aster/ui'
import type { Action, Store } from './drag-store'
import { listOf } from './lists'
import type { Active } from './model'
import type { BoardProps, BoardCard, BoardMove } from './types'

// A finger trembles more than a mouse.
const slop = { touch: 8, pointer: 4 }

export function boardGesture({
  store,
  board,
  node,
  focus,
  begin,
  send,
  cancel,
  refresh,
  move,
}: {
  store: Store
  board: BoardProps
  node: HTMLDivElement | null
  focus: (target: Active, reveal: boolean) => void
  begin: (card: BoardCard, menu: boolean, columnId: string | undefined) => void
  send: (action: Action, move: BoardMove) => void
  cancel: () => void
  refresh: () => void
  move: (x: number, y: number) => void
}): BoardGesture & { start: () => void } {
  function start() {
    const press = store.press()
    if (!press || !node) return
    begin(press.card, false, press.columnId)
    if (store.action()) store.capture(node, press.pointer)
    else cancel()
  }
  return {
    start,
    cancel,
    refresh,
    touching: () => store.press()?.touch === true,
    context(card, columnId) {
      if (!store.press()) begin(card, true, columnId)
    },
    down(event, card, offset, columnId) {
      if (!node || store.press() || store.action()) return
      const track = store.position(card.id, board, columnId)
      if (!track) return
      store.arm(
        {
          card,
          columnId,
          offset,
          pointer: event.pointerId,
          touch: event.pointerType === 'touch',
          original: board,
          start: { x: event.clientX, y: event.clientY },
          width: track.width,
        },
        event.currentTarget,
        cancel,
      )
    },
    move(event) {
      const press = store.press()
      if (!press || press.pointer !== event.pointerId) return
      const { clientX: x, clientY: y } = event
      store.move({ x, y })
      if (store.action()) {
        move(x, y)
        return
      }
      const distance = Math.hypot(press.start.x - x, press.start.y - y)
      if (press.touch) {
        if (distance >= slop.touch) store.stopHold()
      } else if (distance >= slop.pointer) start()
      else if (event.type === 'pointerleave') cancel()
    },
    end(event) {
      const press = store.press()
      if (!press || press.pointer !== event.pointerId) return
      const action = store.action()
      // Transferring implicit touch or pen capture to the board releases the card.
      if (
        action &&
        event.type === 'lostpointercapture' &&
        event.target !== event.currentTarget
      )
        return
      if (event.type !== 'pointerup') {
        cancel()
        return
      }
      store.move({ x: event.clientX, y: event.clientY })
      refresh()
      const hit = store.read()?.hit
      cancel()
      if (action && hit)
        send(action, {
          cardIds: action.ids,
          to: hit.to,
          place: hit.place,
        })
      else if (
        !action &&
        Math.hypot(
          event.clientX - press.start.x,
          event.clientY - press.start.y,
        ) < (press.touch ? slop.touch : slop.pointer)
      ) {
        const id = press.card.id
        const at = board.locateCard(
          id,
          press.columnId === undefined
            ? undefined
            : { columnId: press.columnId },
        )
        if (!at || board.getCard(listOf(at), at.index)?.id !== id) return
        focus({ ...at, id }, true)
        board.onOpen(id)
      }
    },
  }
}
