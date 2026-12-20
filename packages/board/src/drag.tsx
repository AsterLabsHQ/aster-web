import { useLayoutEffect, useState, useSyncExternalStore } from 'react'
import {
  BoardPicture,
  BoardIndicator,
  boardHold,
  boardPosition,
  captureBoard,
  onBoardWindowExit,
  positionBoardOverlay,
  createSearch,
  useEdgeScroll,
  type BoardGesture,
  type BoardMoveMenu,
} from '@aster/ui'
import {
  isSelected,
  selectedCount,
  setGridHeight,
  setSpacerWidth,
  type WindowAxis,
  type WindowOffsets,
  type WindowItem,
} from '@aster/grid'
import { dragValid, dropAt, moveCards, stepMove } from './moving'
import type { BoardMove, BoardProps, BoardCard } from './types'
import type { Active } from './model'

type Point = { x: number; y: number }
type Box = Point & { width: number; height: number }
type Hit = { box: Box; place: BoardMove['place']; id: string }
type Preview = {
  point: Box
  hit: Hit | undefined
  hint: string | undefined
}
type Targets = Awaited<ReturnType<NonNullable<BoardProps['moving']>['targets']>>
type Action = {
  card: BoardCard
  ids: readonly string[]
  members: ReadonlySet<string>
  original: BoardProps
  menu: boolean
}
export type Submission = Action & {
  atDrop: BoardProps
  move: BoardMove
  cards: ReadonlyMap<string, BoardCard>
}
type Press = {
  pointer: number
  start: Point
  offset: Point
  card: BoardCard
  release: () => void
  pan: (direction: 'x' | 'y', dx: number, dy: number) => void
  touch: boolean
  width: number
  original: BoardProps
}
export type Track = {
  node: HTMLElement
  items: readonly WindowItem[]
  width: number
  scroll: (delta: number) => void
  pan: () => (delta: number) => void
}

function corner(node: HTMLElement) {
  const at = boardPosition(node, 0, 0)
  return { x: -at.x, y: -at.y }
}
export function dragStore() {
  let preview: Preview | undefined
  const listeners = new Set<() => void>()
  const tracks = new Map<string, Track>()
  const columns = new Map<string, HTMLElement>()
  let press: Press | undefined
  let action: Action | undefined
  let point: Point | undefined
  let request: ReturnType<typeof createSearch> | undefined
  let targets: Targets | undefined
  let hover: string | undefined
  let stopHover: (() => void) | undefined
  let swipe: 'x' | 'y' | undefined
  let stopBlur: (() => void) | undefined
  let stopPress: (() => void) | undefined
  let refresh: (() => void) | undefined
  function publish(next?: Preview) {
    preview = next
    for (const listener of listeners) listener()
  }
  function reset() {
    swipe = undefined
    stopBlur?.()
    stopBlur = undefined
    stopPress?.()
    stopHover?.()
    request?.abort()
    stopPress = undefined
    stopHover = undefined
    request = undefined
    hover = undefined
    targets = undefined
    action = undefined
    point = undefined
    const previous = press
    press = undefined
    previous?.release()
    publish()
  }
  return {
    tracks,
    columns,
    reset,
    publish,
    read: () => preview,
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    bind(next: () => void) {
      refresh = next
    },
    refresh: () => {
      refresh?.()
    },
    position(id: string, board: BoardProps) {
      const at = board.locateCard(id)
      const track = at && tracks.get(at.columnId)
      const row = track?.items.find((item) => item.index === at?.index)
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
    swiping: () => swipe,
    pan(dx: number, dy: number) {
      stopPress?.()
      swipe ??= Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
      return swipe
    },
    arm(next: Press, begin: () => void, cancel: () => void) {
      stopBlur = onBoardWindowExit(cancel)
      press = next
      point = next.start
      if (next.touch) stopPress = boardHold(begin)
    },
    hover(id: string | undefined, toggle: (id: string) => void) {
      if (id === hover) return
      stopHover?.()
      hover = id
      if (id !== undefined)
        stopHover = boardHold(() => {
          toggle(id)
        })
    },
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
      function resolve(ready: Action) {
        if (job.signal.aborted) return
        action = ready
        show(ready)
        refresh?.()
        void loadTargets(ready.ids, job.signal).then((result) => {
          if (job.signal.aborted) return
          targets = result
          update(result)
          refresh?.()
        }, fail)
      }
      if (next.ids.length) resolve(next)
      else {
        action = next
        show(next)
        const { columns, selection, cardIds } = next.original
        const sources = columns.filter((c) => c.count)
        void Promise.all(
          sources.map((c) => cardIds(c.id, 0, c.count, job.signal)),
        ).then((lists) => {
          if (job.signal.aborted) return
          const positions = new Map<
            string,
            { columnId: string; index: number }
          >()
          lists.forEach((ids, i) => {
            const column = sources.at(i)
            if (column)
              ids.forEach((id, index) => {
                if (isSelected(selection, id))
                  positions.set(id, { columnId: column.id, index })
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
              locateCard: (id) =>
                positions.get(id) ?? next.original.locateCard(id),
            },
          })
        }, fail)
      }
    },
  }
}
type Store = ReturnType<typeof dragStore>

function Overlay({ store, action }: { store: Store; action: Action }) {
  const preview = useSyncExternalStore(store.subscribe, store.read)
  if (!preview) return null
  const { hit, point, hint } = preview
  const { original, card, ids } = action
  function ref(box: Box) {
    return (node: HTMLDivElement | null) => {
      if (!node) return
      setSpacerWidth(node, box.width)
      setGridHeight(node, box.height)
      positionBoardOverlay(node, box.x, box.y)
    }
  }
  return (
    <>
      {hit && <BoardIndicator ref={ref(hit.box)} sorted={hit.box.height > 0} />}
      <BoardPicture
        ref={ref(point)}
        card={card}
        count={
          ids.length ||
          selectedCount(
            original.selection,
            original.columns.reduce((n, c) => n + c.count, 0),
          )
        }
        selected={isSelected(original.selection, card.id)}
        unassignedLabel={original.labels.unassigned}
        hint={hint}
      />
    </>
  )
}

type Layout = {
  node: HTMLDivElement | null
  axis: WindowAxis
  offsets: WindowOffsets
  width: number
  height: number
  expanded: number
  collapsed: number
  header: number
  gap: number
}

export function useDrag(
  store: Store,
  board: BoardProps,
  layout: Layout,
  focus: (target: Active, reveal: boolean) => void,
  submit: (value: Submission) => void,
) {
  const { moving, columns, selection } = board
  const [active, setActive] = useState<Action>()
  const [targets, setTargets] = useState<Targets>()
  const {
    node,
    axis,
    offsets,
    width,
    height,
    expanded,
    collapsed,
    header,
    gap,
  } = layout
  function sample(dx: number, dy: number) {
    const press = store.press()
    const action = store.action()
    const point = store.point()
    if (!node || !point || !press || !action || action.menu || !moving)
      return false
    if (dx) axis.scrollToOffset(offsets.getSnapshot() + dx)
    const local = boardPosition(node, point.x, point.y)
    const column =
      local.x >= 0 && local.x <= width && local.y >= 0 && local.y <= height
        ? columns.find((c) => {
            const el = store.columns.get(c.id)
            if (!el) return false
            const x = boardPosition(el, point.x, point.y).x
            return x >= 0 && x < (c.collapsed ? collapsed : expanded)
          })
        : undefined
    store.hover(
      column?.collapsed === true ? column.id : undefined,
      board.onColumnToggle,
    )
    const allowed = column && store.targets()?.get(column.id)
    let hint = !action.ids.length
      ? board.labels.loading
      : allowed !== undefined && allowed !== 'allowed'
        ? allowed.reason
        : undefined
    let hit: Hit | undefined
    if (column && !column.collapsed && hint === undefined) {
      const id = column.id
      const el = store.columns.get(id)
      const track = store.tracks.get(id)
      if (dy) track?.scroll(dy)
      if (el) {
        const { x, y } = corner(el)
        if (moving.order === 'sorted') {
          hit = {
            id,
            box: { x, y, width: expanded, height },
            place: { kind: 'sorted' },
          }
          hint = moving.labels.sortedBy
        } else if (!column.count) {
          hit = {
            id,
            box: { x, y: y + header, width: expanded, height: 0 },
            place: { kind: 'start' },
          }
        } else if (track) {
          const origin = corner(track.node)
          const drop = dropAt(
            track.items.map((item) => ({
              index: item.index,
              start: item.start,
              end: item.end - gap,
            })),
            point.y - origin.y,
            column.count,
            (i) => board.getCard(id, i)?.id,
            action.members,
          )
          if (drop)
            hit = {
              id,
              box: {
                x: origin.x,
                y: origin.y + drop.line,
                width: track.width,
                height: 0,
              },
              place: drop.place,
            }
        }
      }
    }
    store.publish({
      hit,
      hint,
      point: {
        x: point.x - press.offset.x,
        y: point.y - press.offset.y,
        width: press.width,
        height: 0,
      },
    })
    return true
  }
  const edge = useEdgeScroll(
    node,
    { left: 0, top: header, width, height: height - header },
    sample,
  )
  function cancel() {
    edge.stop()
    store.reset()
    setActive(undefined)
    setTargets(undefined)
  }
  function refresh() {
    sample(0, 0)
  }
  const anchor =
    active?.menu === true ? board.locateCard(active.card.id) : undefined
  const invalid =
    active !== undefined &&
    (!moving ||
      (active.menu &&
        (!anchor ||
          !columns.some((c) => c.id === anchor.columnId && !c.collapsed) ||
          board.getCard(anchor.columnId, anchor.index)?.id !==
            active.card.id)) ||
      (active.ids.length > 0 && !dragValid(board, active.ids, active.original)))
  if (invalid) {
    setActive(undefined)
    setTargets(undefined)
  }
  useLayoutEffect(() => {
    store.bind(refresh)
    if (!active && store.action()) {
      edge.stop()
      store.reset()
    } else refresh()
  })
  useLayoutEffect(
    () => () => {
      store.reset()
    },
    [store],
  )

  function select(card: BoardCard, show: boolean) {
    const at = board.locateCard(card.id)
    if (at) focus({ ...at, id: card.id }, show)
  }
  function begin(card: BoardCard, menu: boolean) {
    if (!moving || moving.pending.size || store.action()) return
    const selected = isSelected(selection, card.id)
    const original = store.press()?.original ?? board
    const members =
      selected && selection.mode === 'some' ? selection.ids : new Set([card.id])
    const ids =
      selected &&
      (selection.mode === 'all' ||
        [...members].some((id) => !original.locateCard(id)))
        ? []
        : [...members]
    if (ids.length && !dragValid(board, ids, original)) return
    select(card, menu)
    store.begin(
      { card, ids, members, original, menu },
      setActive,
      setTargets,
      cancel,
    )
    const point = store.point()
    if (point) edge.move(point.x, point.y)
  }
  function send(action: Action, move: BoardMove) {
    if (
      !move.cardIds.length ||
      !dragValid(board, move.cardIds, action.original)
    )
      return
    const destination = columns.find((c) => c.id === move.toColumn)
    if (!destination) return
    if (destination.collapsed) board.onColumnToggle(destination.id)
    const cards = new Map([
      ...moveCards(action.original, move.cardIds),
      ...moveCards(board, move.cardIds),
    ])
    submit({ ...action, move, cards, atDrop: board })
    moving?.onMove(move)
  }
  function step(card: BoardCard, direction: number) {
    const move = stepMove(board, card.id, direction)
    if (move && moving?.pending.size === 0)
      send(
        {
          card,
          original: board,
          menu: true,
          ids: move.cardIds,
          members: new Set(move.cardIds),
        },
        move,
      )
  }
  const gesture: BoardGesture = {
    cancel,
    refresh,
    context(card) {
      if (!store.press()) begin(card, true)
    },
    down(event, card, offset) {
      if (!node || store.press() || store.action()) return
      const track = store.position(card.id, board)
      if (!track) return
      const pointer = event.pointerId
      const touch = event.pointerType === 'touch'
      const left = offsets.getSnapshot()
      const origin = board.locateCard(card.id)
      const vertical = origin && store.tracks.get(origin.columnId)?.pan()
      store.arm(
        {
          card,
          offset,
          pointer,
          pan(direction, dx, dy) {
            if (direction === 'x') axis.scrollToOffset(left + dx)
            else vertical?.(dy)
          },
          touch,
          original: board,
          start: { x: event.clientX, y: event.clientY },
          width: track.width,
          release: captureBoard(node, pointer),
        },
        () => {
          begin(card, false)
        },
        cancel,
      )
    },
    move(event) {
      const press = store.press()
      if (!press || press.pointer !== event.pointerId) return
      const x = event.clientX,
        y = event.clientY
      store.move({ x, y })
      if (!store.action()) {
        const dx = press.start.x - x,
          dy = press.start.y - y
        if (!store.swiping() && Math.hypot(dx, dy) < 4) return
        if (press.touch) {
          press.pan(store.pan(dx, dy), dx, dy)
          return
        }
        if (moving?.pending.size !== 0) {
          cancel()
          return
        }
        begin(press.card, false)
      }
      edge.move(x, y)
    },
    end(event) {
      const press = store.press()
      if (!press || press.pointer !== event.pointerId) return
      const action = store.action()
      if (event.type !== 'pointerup' || store.swiping()) {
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
          toColumn: hit.id,
          place: hit.place,
        })
      else if (
        !action &&
        Math.hypot(
          event.clientX - press.start.x,
          event.clientY - press.start.y,
        ) < 4
      ) {
        const id = press.card.id
        const at = board.locateCard(id)
        if (!at || board.getCard(at.columnId, at.index)?.id !== id) return
        focus({ ...at, id }, true)
        board.onOpen(id)
      }
    },
  }
  function reason(id: string) {
    if (active?.menu === true && !active.ids.length) return board.labels.loading
    const target = targets?.get(id)
    return target === 'allowed' ? undefined : target?.reason
  }
  const manual = moving?.order === 'manual'
  const menu: BoardMoveMenu | undefined =
    active?.menu === true && moving
      ? {
          label: moving.labels.moveTo,
          columns,
          reason,
          up: manual ? moving.labels.up : undefined,
          down: manual ? moving.labels.down : undefined,
          close() {
            cancel()
            select(active.card, true)
          },
          choose(id) {
            if (!active.ids.length || reason(id) !== undefined) return
            cancel()
            send(active, {
              cardIds: active.ids,
              toColumn: id,
              place: { kind: manual ? 'start' : 'sorted' },
            })
          },
          step(direction) {
            if (!active.ids.length) return
            cancel()
            step(active.card, direction)
          },
          canStep(direction) {
            return (
              active.ids.length > 0 &&
              !!stepMove(board, active.card.id, direction)
            )
          },
        }
      : undefined
  return {
    gesture: moving ? gesture : undefined,
    overlay:
      active && !active.menu ? (
        <Overlay store={store} action={active} />
      ) : undefined,
    menu,
    menuId: active?.menu === true ? active.card.id : undefined,
    dragging: active && !active.menu ? active.members : undefined,
    forbidden: (id: string) =>
      !!active && !active.menu && reason(id) !== undefined,
    key(key: string, alt: boolean, card: BoardCard | undefined) {
      if (store.press()) {
        if (key === 'Escape') cancel()
        return true
      }
      if (!moving || !card) return false
      if (alt && (key === 'ArrowUp' || key === 'ArrowDown')) {
        if (manual) step(card, key === 'ArrowUp' ? -1 : 1)
      } else if (!alt && key.toLowerCase() === 'm') begin(card, true)
      else return false
      return true
    },
  }
}
