import type { BoardColumn, BoardList, BoardProps } from './types'
import type { useDrag } from './drag'
import type { Projection } from './moving'
import { dragStore } from './drag-store'
import { rangeReporter } from './windows'
import type { Active } from './model'
export type Press = 'open' | 'toggle' | 'extend'
export type CardAction = (list: BoardList, index: number, mode: Press) => void

export function focusState() {
  let inside = false
  let restoring = false
  return {
    enter() {
      inside = true
    },
    leave: () => {
      inside = false
    },
    restoring: () => restoring,
    inside: () => inside,
    restore(focus?: () => void) {
      if (!inside || !focus) return
      restoring = true
      try {
        focus()
      } finally {
        restoring = false
      }
    },
  }
}

export function createSession() {
  let pending:
    (BoardList & ({ height: number } | { index: number })) | undefined
  let requested: Active | undefined
  let anchor: Active | undefined
  const focus = new Map<string, () => void>()
  const ports = new Map<
    string,
    {
      reveal: (index: number) => void
      midpoint: (index: number) => number
      at: (height: number) => number
      page: (index: number, direction: number) => number
    }
  >()
  const report = rangeReporter()
  const saved = new Map<
    string,
    {
      offset: () => number
      remember: (value: number) => void
      sizes: Map<number, number>
      revision: string
    }
  >()
  return {
    request(target?: Active) {
      requested = target
    },
    requested: () => requested,
    defer(next?: typeof pending) {
      pending = next
    },
    pending: () => pending,
    drag: dragStore(),
    focus,

    ports,
    report,
    saved,
    anchor: () => anchor,
    setAnchor(next?: Active) {
      anchor = next
    },
  }
}
export type Session = ReturnType<typeof createSession>

export type ColumnProps = {
  board: Projection
  sourceReport: BoardProps['onRangeChange']
  drag: Omit<ReturnType<typeof useDrag>, 'gesture' | 'overlay'>
  column: BoardColumn
  session: Session
  estimate: number
  padding: number
  active: number
  current: boolean
  visible: boolean
  selected: boolean
  busy: string | undefined
  onReady: (list: BoardList) => void
  press: CardAction
  revision: string
}
