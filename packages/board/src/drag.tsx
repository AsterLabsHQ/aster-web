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
  dragValid,
  dropAt,
  waitingMove,
  sameOrder,
  stepMove,
  type Projection,
  type Waiting,
} from './moving'
import type { BoardMove, BoardCard } from './types'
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
  gap: number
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
    if (
      hit &&
      sameOrder(board, {
        cardIds: action.ids,
        toColumn: hit.id,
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
    const target = targets?.get(id)
    return target === 'allowed' ? undefined : target?.reason
  }
  const manual = moving?.order === 'manual'
  const menu: BoardMoveMenu | undefined =
    active?.menu === true && moving
      ? {
          label: moving.labels.moveTo,
          current:
            anchor &&
            active.ids.length &&
            active.ids.every(
              (id) =>
                (board.locateCard(id) ?? active.original.locateCard(id))
                  ?.columnId === anchor.columnId,
            )
              ? anchor.columnId
              : undefined,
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
