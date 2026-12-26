import { useLayoutEffect, useState, useSyncExternalStore } from 'react'
import {
  BoardPicture,
  BoardIndicator,
  boardPosition,
  positionBoardOverlay,
  useEdgeScroll,
  type BoardMoveMenu,
} from '@aster/ui'
import {
  isSelected,
  setGridHeight,
  setSpacerWidth,
  type WindowAxis,
  type WindowOffsets,
} from '@aster/grid'
import {
  commonOrigin,
  targetReason,
  dragValid,
  dropAt,
  waitingMove,
  sameOrder,
  stepMove,
  type Projection,
  type Waiting,
} from './moving'
import type { BoardMove, BoardCard, BoardLane, BoardList } from './types'
import { listKey, listOf, listCount } from './lists'
import { boardGesture } from './gesture'
import type { Active } from './model'

import {
  corner,
  type Store,
  type Targets,
  type Action,
  type Hit,
  type Box,
} from './drag-store'
export type Submission = Waiting & { card: BoardCard; menu: boolean }
function Overlay({ store, action }: { store: Store; action: Action }) {
  const preview = useSyncExternalStore(store.subscribe, store.read)
  if (!preview) return null
  const { hit, point, hint } = preview
  const { original, card, count } = action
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
      <BoardPicture
        ref={ref(point)}
        card={card}
        count={count}
        selected={isSelected(original.selection, card.id)}
        unassignedLabel={original.labels.unassigned}
        hint={hint}
      />
      {hit && <BoardIndicator ref={ref(hit.box)} sorted={hit.box.height > 0} />}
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
  laneHeader: number
  inset: number
  gap: number
}

function laneAt(
  store: Store,
  lanes: readonly BoardLane[],
  y: number,
  layout: Layout,
) {
  // The active lane can be mounted far outside the contiguous window.
  let start = -Infinity
  let id: string | undefined
  for (const [key, element] of store.lanes) {
    const top = corner(element).y
    if (top <= y && top > start) {
      start = top
      id = key
    }
  }
  if (id === undefined) return
  const index = lanes.findIndex((lane) => lane.id === id)
  if (index < 0) return
  const lane = lanes.at(index)
  if (!lane) return
  const next = lanes.at(index + 1)
  const following = next && store.lanes.get(next.id)
  const top = start + layout.laneHeader
  let bottom = top
  if (following) bottom = corner(following).y - layout.inset
  else if (!lane.collapsed) {
    for (const columnId of store.columns.keys()) {
      const track = store.tracks.get(listKey({ columnId, laneId: id }))
      if (track) bottom = Math.max(bottom, top + track.height())
    }
  }
  if (y >= bottom) return
  return { lane, top, bottom }
}

export function useDrag(
  store: Store,
  board: Projection,
  layout: Layout,
  focus: (target: Active, reveal: boolean) => void,
  submit: (value: Submission) => void,
) {
  const { moving, columns } = board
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
    laneHeader,
    gap,
  } = layout
  function originOf(action: Action) {
    return commonOrigin(action.ids, (id) => action.from.get(id))
  }
  const own: Partial<BoardList> = active ? originOf(active) : {}
  function sample(dx: number, dy: number) {
    const press = store.press()
    const action = store.action()
    const point = store.point()
    if (!node || !point || !press || !action || action.menu || !moving)
      return false
    if (dx) axis.scrollToOffset(offsets.getSnapshot() + dx)
    if (dy) store.scrollY(dy)
    const local = boardPosition(node, point.x, point.y)
    const inside =
      local.x >= 0 && local.x <= width && local.y >= 0 && local.y <= height
    const column = inside
      ? columns.find((c) => {
          const el = store.columns.get(c.id)
          if (!el) return false
          const x = boardPosition(el, point.x, point.y).x
          return x >= 0 && x < (c.collapsed ? collapsed : expanded)
        })
      : undefined
    const row =
      inside && board.lanes && local.y >= header
        ? laneAt(store, board.lanes, point.y, layout)
        : undefined
    const lane = row?.lane
    store.hoverColumn(
      column?.collapsed === true ? column.id : undefined,
      board.onColumnToggle,
    )
    store.hoverLane(
      lane?.collapsed === true ? lane.id : undefined,
      board.onLaneToggle,
    )
    const target = lane ? { laneId: lane.id } : {}
    const to = column ? { columnId: column.id, ...target } : undefined
    let hint = !action.ids.length
      ? board.labels.loading
      : targetReason(
          store.targets(),
          to ?? target,
          action === active ? own : originOf(action),
        )
    let hit: Hit | undefined
    if (
      column &&
      !column.collapsed &&
      to &&
      hint === undefined &&
      (!board.lanes || (row && !row.lane.collapsed))
    ) {
      const track = store.tracks.get(listKey(to))
      if (dy && !row) track?.scroll(dy)
      const el = store.columns.get(column.id)
      const count = listCount(board, to)
      if (el && count !== undefined) {
        const { x, y } = corner(el)
        const top = point.y - local.y
        const visibleStart = top + header + laneHeader
        const visibleEnd = top + height
        if (moving.order === 'sorted') {
          const start = row ? Math.max(row.top, visibleStart) : y
          const end = row ? Math.min(row.bottom, visibleEnd) : y + height
          if (start < end) {
            hit = {
              to,
              box: { x, y: start, width: expanded, height: end - start },
              place: { kind: 'sorted' },
            }
            hint = moving.labels.sortedBy
          }
        } else if (!count) {
          hit = {
            to,
            box: { x, y: row?.top ?? y + header, width: expanded, height: 0 },
            place: { kind: 'start' },
          }
        } else if (track) {
          const origin = corner(track.node)
          const drop = dropAt(
            track.items().map((item) => ({
              index: item.index,
              start: item.start,
              end: item.end - gap,
            })),
            point.y - origin.y,
            count,
            (i) => board.getCard(to, i)?.id,
            action.members,
            track.shown,
          )
          if (drop)
            hit = {
              to,
              box: {
                x: origin.x,
                y: origin.y + drop.line,
                width: track.width,
                height: 0,
              },
              place: drop.place,
            }
        }
        if (
          row &&
          hit &&
          hit.box.y < visibleStart &&
          (hit.place.kind === 'start' || hit.place.kind === 'end')
        ) {
          hit = { ...hit, box: { ...hit.box, y: visibleStart } }
        }
        if (
          row &&
          hit &&
          (hit.box.y < visibleStart ||
            hit.box.y >= visibleEnd ||
            hit.box.y > row.bottom)
        )
          hit = undefined
      }
    }
    if (
      hit &&
      sameOrder(board, {
        cardIds: action.ids,
        from: action.from,
        to: hit.to,
        place: hit.place,
      })
    ) {
      hit = undefined
      hint = undefined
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
    {
      left: 0,
      top: header + laneHeader,
      width,
      height: height - header - laneHeader,
    },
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
    active?.menu === true
      ? board.locateCard(active.card.id, active.from.get(active.card.id))
      : undefined
  const invalid =
    active !== undefined &&
    (!moving ||
      (active.menu &&
        (!anchor ||
          !columns.some((c) => c.id === anchor.columnId && !c.collapsed) ||
          (board.lanes !== undefined &&
            !board.lanes.some((l) => l.id === anchor.laneId && !l.collapsed)) ||
          board.getCard(listOf(anchor), anchor.index)?.id !==
            active.card.id)) ||
      (active.ids.length > 0 &&
        !dragValid(board, active.ids, active.original, active.from)))
  if (invalid) {
    setActive(undefined)
    setTargets(undefined)
  }
  function send(action: Action, request: BoardMove) {
    const move = { ...request, from: action.from }
    if (
      action.denied !== undefined ||
      !move.cardIds.length ||
      !dragValid(board, move.cardIds, action.original, action.from)
    )
      return
    const destination = columns.find((c) => c.id === move.to.columnId)
    if (!destination || sameOrder(board, move)) return
    if (destination.collapsed) board.onColumnToggle(destination.id)
    submit({
      card: action.card,
      menu: action.menu,
      ...waitingMove(board, move, action.original),
    })
  }
  function step(
    action: Action,
    direction: number,
    answer: Targets | undefined,
  ) {
    if (!answer || answer.rankReason !== undefined) return
    return stepMove(board, action.card.id, direction, {
      cardIds: action.ids,
      from: action.from,
    })
  }
  function perform(
    action: Action,
    direction: number,
    answer: Targets | undefined,
  ) {
    const move = step(action, direction, answer)
    cancel()
    if (move) send(action, move)
  }
  // A key asks for a step before it is known if there may be one.
  function stepByKey(action: Action, answer: Targets) {
    if (action.direction !== undefined && answer.rankReason === undefined)
      perform(action, action.direction, answer)
  }
  const gesture = boardGesture({
    store,
    board,
    node,
    focus,
    begin,
    send,
    cancel,
    refresh,
    move: edge.move,
  })
  useLayoutEffect(() => {
    store.bind(refresh, gesture.start, stepByKey)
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

  function select(card: BoardCard, show: boolean, source?: BoardList) {
    const at = board.locateCard(card.id, source)
    if (at) focus({ ...at, id: card.id }, show)
  }
  function begin(
    card: BoardCard,
    menu: boolean,
    columnId: string | undefined,
    direction?: number,
  ) {
    if (!moving || board.pending?.has(card.id) === true || store.action())
      return
    const original = store.press()?.original ?? board
    const picked = store.selectionFor(original, card.id, columnId)
    if (
      picked.ids.length &&
      !dragValid(board, picked.ids, original, picked.from)
    )
      return
    select(card, menu, picked.from.get(card.id))
    store.begin(
      { card, original, menu, direction, ...picked },
      setActive,
      setTargets,
      cancel,
    )
    const point = store.point()
    if (point) edge.move(point.x, point.y)
  }
  function reason(id: string) {
    if (active?.menu === true && !active.ids.length) return board.labels.loading
    return targetReason(targets, { columnId: id }, own)
  }
  const manual = moving?.order === 'manual'
  const menu: BoardMoveMenu | undefined =
    active?.menu === true &&
    moving &&
    (active.direction === undefined || targets?.rankReason !== undefined)
      ? {
          label: moving.labels.moveTo,
          current: own.columnId,
          columns,
          reason,
          up: manual ? moving.labels.up : undefined,
          down: manual ? moving.labels.down : undefined,
          close() {
            cancel()
            select(active.card, true, active.from.get(active.card.id))
          },
          choose(id) {
            if (!active.ids.length || reason(id) !== undefined) return
            cancel()
            send(active, {
              cardIds: active.ids,
              to: { columnId: id },
              place: { kind: manual ? 'start' : 'sorted' },
            })
          },
          step(direction) {
            perform(active, direction, targets)
          },
          canStep(direction) {
            return (
              active.ids.length > 0 &&
              step(active, direction, targets) !== undefined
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
    menuColumn: anchor?.columnId,
    dragging: active && !active.menu ? active.members : undefined,
    sources: active?.from,
    forbiddenLane: (laneId: string) =>
      !!active &&
      !active.menu &&
      targetReason(targets, { laneId }, own) !== undefined,
    forbidden: (id: string) =>
      !!active && !active.menu && reason(id) !== undefined,
    key(
      key: string,
      alt: boolean,
      card: BoardCard | undefined,
      columnId?: string,
    ) {
      if (store.press() || store.action()) {
        if (key === 'Escape') cancel()
        return true
      }
      if (!moving || !card) return false
      if (alt && (key === 'ArrowUp' || key === 'ArrowDown')) {
        if (manual) begin(card, true, columnId, key === 'ArrowUp' ? -1 : 1)
      } else if (!alt && key.toLowerCase() === 'm') begin(card, true, columnId)
      else return false
      return true
    },
  }
}
