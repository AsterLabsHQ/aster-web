import {
  boardHold,
  boardHover,
  watchBoardTouch,
  boardPosition,
  captureBoard,
  onBoardWindowExit,
  createSearch,
} from '@aster/ui'
import { isSelected, type WindowItem } from '@aster/grid'
import type { BoardMove, BoardProps, BoardCard, BoardList } from './types'
import { listKey, sameList } from './lists'
import { orderedOrigins, selectedOrigins } from './origins'
type Point = { x: number; y: number }
export type Box = Point & { width: number; height: number }
export type Hit = { box: Box; place: BoardMove['place']; to: BoardList }
type Preview = {
  point: Box
  hit: Hit | undefined
  hint: string | undefined
}
export type Targets = Awaited<
  ReturnType<NonNullable<BoardProps['moving']>['targets']>
>
export type Action = {
  card: BoardCard
  ids: readonly string[]
  members: ReadonlySet<string>
  original: BoardProps
  menu: boolean
  count: number
  denied: string | undefined
  from: ReadonlyMap<string, BoardList>
  direction?: number | undefined
}

type Press = {
  columnId: string | undefined
  pointer: number
  start: Point
  offset: Point
  card: BoardCard
  touch: boolean
  width: number
  original: BoardProps
}
export type Track = {
  node: HTMLElement
  items: () => readonly Pick<WindowItem, 'index' | 'start' | 'end'>[]
  height: () => number
  shown: number
  width: number
  scroll: (delta: number) => void
}

export function corner(node: HTMLElement) {
  const at = boardPosition(node, 0, 0)
  return { x: -at.x, y: -at.y }
}
function hoverTimer() {
  let current: string | undefined
  let stop: (() => void) | undefined
  return (id?: string, toggle?: (id: string) => void) => {
    if (id === current) return
    stop?.()
    current = id
    stop =
      id !== undefined && toggle
        ? boardHover(() => {
            toggle(id)
          })
        : undefined
  }
}

function sourcesFor(board: BoardProps) {
  const sources: { list: BoardList; count: number }[] = []
  for (const column of board.columns) {
    const columnId = column.id
    if (!column.count) continue
    if (!board.lanes) sources.push({ list: { columnId }, count: column.count })
    else
      for (const lane of board.lanes) {
        const count = lane.counts.get(columnId) ?? 0
        if (count) sources.push({ list: { columnId, laneId: lane.id }, count })
      }
  }
  return sources
}

export function dragStore() {
  let preview: Preview | undefined
  const listeners = new Set<() => void>()
  const tracks = new Map<string, Track>()
  const columns = new Map<string, HTMLElement>()
  const lanes = new Map<string, HTMLElement>()
  let vertical: ((dy: number) => void) | undefined
  let press: Press | undefined
  let action: Action | undefined
  let point: Point | undefined
  let request: ReturnType<typeof createSearch> | undefined
  let targets: Targets | undefined
  const hoverColumn = hoverTimer()
  const hoverLane = hoverTimer()
  let release: (() => void) | undefined
  let stopTouch: (() => void) | undefined
  let hold: (() => void) | undefined
  let stopBlur: (() => void) | undefined
  let stopPress: (() => void) | undefined
  let refresh: (() => void) | undefined
  let step: ((action: Action, targets: Targets) => void) | undefined
  function publish(next?: Preview) {
    preview = next
    for (const listener of listeners) listener()
  }
  function reset() {
    stopTouch?.()
    stopTouch = undefined
    stopBlur?.()
    stopBlur = undefined
    stopPress?.()
    hoverColumn()
    hoverLane()
    request?.abort()
    stopPress = undefined
    request = undefined
    targets = undefined
    action = undefined
    point = undefined
    press = undefined
    release?.()
    release = undefined
    publish()
  }
  return {
    ...selectedOrigins(),
    tracks,
    columns,
    lanes,
    bindScroll(fn?: (dy: number) => void) {
      vertical = fn
    },
    scrollY: (dy: number) => {
      vertical?.(dy)
    },
    reset,
    publish,
    read: () => preview,
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    bind(
      next: () => void,
      onHold: () => void,
      onTargets: (action: Action, targets: Targets) => void,
    ) {
      hold = onHold
      step = onTargets
      refresh = next
    },
    refresh: () => {
      refresh?.()
    },
    position(id: string, board: BoardProps, columnId?: string) {
      const at = board.locateCard(
        id,
        columnId === undefined ? undefined : { columnId },
      )
      const track = at && tracks.get(listKey(at))
      const row = track?.items().find((item) => item.index === at?.index)
      if (!track || !row) return
      const { x, y } = corner(track.node)
      return { x, y: y + row.start, width: track.width }
    },
    press: () => press,
    action: () => action,
    point: () => point,
    targets: () => targets,
    move(next: Point) {
      point = next
    },
    arm(next: Press, card: HTMLElement, cancel: () => void) {
      stopBlur = onBoardWindowExit(cancel)
      press = next
      point = next.start
      if (next.touch) {
        // Chromium decides whether a touch can be cancelled at touchstart.
        stopTouch = watchBoardTouch(card, () => !!action)
        stopPress = boardHold(() => hold?.())
      }
    },
    stopHold() {
      stopPress?.()
      stopPress = undefined
    },
    capture(node: HTMLElement, pointer: number) {
      release = captureBoard(node, pointer)
    },
    hoverColumn,
    hoverLane,
    begin(
      next: Action,
      show: (action: Action) => void,
      update: (targets: Targets) => void,
      cancel: () => void,
    ) {
      const moving = next.original.moving
      if (!moving) return
      const loadTargets = moving.targets
      const job = createSearch()
      request = job
      function fail() {
        if (!job.signal.aborted) cancel()
      }
      function receive(result: Targets) {
        if (job.signal.aborted) return
        targets = result
        update(result)
        refresh?.()
        if (action) step?.(action, result)
      }
      function resolve(ready: Action) {
        if (job.signal.aborted) return
        const { ids, from } = orderedOrigins(
          ready.original,
          ready.ids,
          ready.from,
        )
        action = { ...ready, ids, from }
        show(action)
        refresh?.()
        if (ready.denied !== undefined) {
          const blocked = { reason: ready.denied }
          receive({
            columns: new Map(
              ready.original.columns.map(({ id }) => [id, blocked]),
            ),
            rankReason: blocked.reason,
          })
          return
        }
        void loadTargets(ids, job.signal, from).then(receive, fail)
      }
      if (next.ids.length) resolve(next)
      else {
        action = next
        show(next)
        const { selection, cardIds } = next.original
        const sources = sourcesFor(next.original)
        void Promise.all(
          sources.map(({ list, count }) => cardIds(list, 0, count, job.signal)),
        ).then((lists) => {
          if (job.signal.aborted) return
          const positions = new Map<string, BoardList & { index: number }>()
          lists.forEach((ids, i) => {
            const source = sources.at(i)
            if (source)
              ids.forEach((id, index) => {
                const preferred = next.from.get(id)
                if (
                  isSelected(selection, id) &&
                  (!preferred || sameList(preferred, source.list))
                )
                  positions.set(id, { ...source.list, index })
              })
          })
          const ids =
            selection.mode === 'some'
              ? [...selection.ids]
              : [...positions.keys()]
          if (!positions.has(next.card.id) || positions.size !== ids.length) {
            fail()
            return
          }
          resolve({
            ...next,
            ids,
            members: selection.mode === 'some' ? selection.ids : new Set(ids),
            original: {
              ...next.original,
              locateCard: (id, list) =>
                positions.get(id) ?? next.original.locateCard(id, list),
            },
          })
        }, fail)
      }
    },
  }
}
export type Store = ReturnType<typeof dragStore>
