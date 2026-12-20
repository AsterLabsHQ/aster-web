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
  selectedCount,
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
    laneHeader,
    gap,
  } = layout
  function originOf(action: Action) {
    return commonOrigin(
      action.ids,
      (id) => board.locateCard(id) ?? action.original.locateCard(id),
    )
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
    active?.menu === true ? board.locateCard(active.card.id) : undefined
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
      (active.ids.length > 0 && !dragValid(board, active.ids, active.original)))
  if (invalid) {
    setActive(undefined)
    setTargets(undefined)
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
    store.bind(refresh, gesture.start)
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
    if (!moving || board.pending?.has(card.id) === true || store.action())
      return
    const selected = !(menu && board.lanes) && isSelected(selection, card.id)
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
    const destination = columns.find((c) => c.id === move.to.columnId)
    if (!destination || sameOrder(board, move)) return
    if (destination.collapsed) board.onColumnToggle(destination.id)
    submit({
      card: action.card,
      menu: action.menu,
      ...waitingMove(board, move, action.original),
    })
  }
  function step(card: BoardCard, direction: number) {
    const move = stepMove(board, card.id, direction)
    if (move)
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
  function reason(id: string) {
    if (active?.menu === true && !active.ids.length) return board.labels.loading
    return targetReason(targets, { columnId: id }, own)
  }
  const manual = moving?.order === 'manual'
  const menu: BoardMoveMenu | undefined =
    active?.menu === true && moving
      ? {
          label: moving.labels.moveTo,
          current: own.columnId,
          columns,
          reason,
          up: manual ? moving.labels.up : undefined,
          down: manual ? moving.labels.down : undefined,
          close() {
            cancel()
            select(active.card, true)
          },
          choose(id) {
            if (!anchor || !active.ids.length || reason(id) !== undefined)
              return
            cancel()
            send(active, {
              cardIds: active.ids,
              to: { ...listOf(anchor), columnId: id },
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
    forbiddenLane: (laneId: string) =>
      !!active &&
      !active.menu &&
      targetReason(targets, { laneId }, own) !== undefined,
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
