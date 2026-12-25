import {
  createContext,
  useContext,
  Fragment,
  memo,
  useId,
  useState,
  useLayoutEffect,
} from 'react'
import {
  setSpacerWidth,
  setGridHeight,
  useWindow,
  useObservedRef,
  type WindowItem,
  type WindowSnapshot,
  type WindowAxis,
} from '@aster/grid'
import {
  BoardHeadings,
  BoardColumnFrame,
  BoardSpace,
  BoardLaneFrame,
  BoardCell,
  BoardMore,
} from '@aster/ui'
import type { BoardColumn, BoardList, BoardLane } from './types'
import type { Active } from './model'
import { boardList, listKey, sameList } from './lists'
import {
  shown,
  firstBatch,
  nextBatch,
  laneHeader,
  moreButton,
  focusKey,
  laneFocusKey,
} from './navigation'
import type { ColumnProps, Session } from './session'
import { corner } from './drag-store'
import { CardList } from './card-list'
import { neighbor } from './windows'

type Layout = Omit<ColumnProps, 'column' | 'current' | 'visible' | 'active'> & {
  lanes: readonly BoardLane[]
  toggle: (id: string) => void
  active: Active | undefined
  opened: Active | undefined
  items: readonly WindowItem[]
  limits: ReadonlyMap<string, number>
  element: HTMLDivElement | null
  height: number
  header: number
  laneHeader: number
  inset: number
  gap: number
  width: number
  showMore: (list: BoardList) => void
  enter: (target: Active) => void
  restore: () => void
  leave: () => void
}

function bind(session: Session, key: string) {
  return (focus: (() => void) | null) => {
    if (focus) session.focus.set(key, focus)
    else session.focus.delete(key)
  }
}

function Space({
  size,
  horizontal = false,
}: {
  size: number
  horizontal?: boolean
}) {
  function attach(node: HTMLDivElement | null) {
    if (node) (horizontal ? setSpacerWidth : setGridHeight)(node, size)
  }
  return <BoardSpace ref={attach} horizontal={horizontal} />
}

function Headings({ layout }: { layout: Layout }) {
  const { board, session, active, items, drag, enter, leave } = layout
  function heading({ start, index }: WindowItem) {
    const column = board.columns.at(index)
    if (!column) return
    const { id, collapsed, count } = column
    const opened =
      layout.opened?.columnId === id && layout.opened.laneId === undefined
    function target(node: HTMLElement | null) {
      if (node) session.drag.columns.set(id, node)
      else session.drag.columns.delete(id)
    }
    function position(node: HTMLDivElement | null) {
      if (node) setSpacerWidth(node, start)
    }
    function focus() {
      if (collapsed || !count) enter({ columnId: id, index: -1, id: undefined })
    }
    function toggle() {
      board.onColumnToggle(id)
    }
    function add() {
      board.onAdd?.({ columnId: id })
    }
    return (
      <BoardColumnFrame
        key={id}
        headingOnly
        current={active?.columnId === id}
        ref={position}
        targetRef={target}
        forbidden={drag.forbidden(id)}
        column={column}
        active={active?.columnId === id && active.laneId === undefined}
        activeDescendant={undefined}
        focusRef={bind(session, listKey(boardList(id)))}
        returnRef={board.focusRef}
        opened={opened}
        labels={board.labels}
        onFocus={focus}
        onBlur={leave}
        onToggle={toggle}
        onAdd={board.onAdd ? add : undefined}
      >
        {null}
      </BoardColumnFrame>
    )
  }
  return <BoardHeadings>{items.map(heading)}</BoardHeadings>
}

function cellNodes() {
  const cards = new Map<number, HTMLDivElement>()
  let end: HTMLDivElement | null = null
  let more: HTMLDivElement | null = null
  return {
    measure: (node: HTMLDivElement | null, index: number) => {
      if (node) cards.set(index, node)
      else cards.delete(index)
    },
    finish: (node: HTMLDivElement | null) => {
      end = node
      if (node) setGridHeight(node, 0)
    },
    more: (node: HTMLDivElement | null) => {
      more = node
    },
    items: (top: number, size: number) => {
      const rows = []
      for (let index = 0; index < size; index++) {
        const node = cards.get(index)
        const next = cards.get(index + 1) ?? end
        if (node && next)
          rows.push({
            index,
            start: corner(node).y - top,
            end: corner(next).y - top,
          })
      }
      return rows
    },
    button: () => more,
  }
}
const cells = createContext<Layout | null>(null)

function cellColumn(column: BoardColumn, count: number) {
  return { ...column, count }
}
function flowItems(size: number, estimate: number) {
  return Array.from({ length: size }, (_, index) => ({
    index,
    size: estimate,
    start: 0,
  }))
}
function isMore(current: Active | undefined) {
  return current?.part === 'more'
}
function isHeader(active: Active | undefined, lane: BoardLane) {
  return active?.laneId === lane.id && active.part === 'lane'
}
function createContainer() {
  let currentNode: HTMLDivElement | null = null
  return {
    attach: (node: HTMLDivElement | null) => {
      currentNode = node
    },
    get: () => currentNode,
  }
}

function Cell({ lane, column }: { lane: BoardLane; column: BoardColumn }) {
  const layout = useContext(cells)
  if (!layout) throw Error('BOARD_LANE_REQUIRED')
  const {
    active,
    limits,
    session,
    board,
    drag,
    enter,
    leave,
    showMore,
    estimate,
    busy,
    selected,
    press,
    width,
    onReady,
    element,
    header,
    laneHeader,
    height,
    padding,
  } = layout
  const list = boardList(column.id, lane.id)
  const key = listKey(list)
  const count = lane.counts.get(column.id) ?? 0
  const size = column.collapsed ? 0 : shown(count, list, limits)
  const current = active && sameList(active, list) ? active : undefined
  const index = current?.index ?? -1
  const prefix = useId()
  const [{ measure, finish, more: attachMore, items: readItems, button }] =
    useState(cellNodes)
  const [{ attach: attachContainer, get: getContainer }] =
    useState(createContainer)
  useLayoutEffect(() => {
    const node = getContainer()
    if (!node || column.collapsed || !element) return
    const items = () => readItems(corner(node).y, size)
    const midpoint = (i: number) => {
      const row = items().at(i)
      return row ? (row.start + row.end) / 2 : 0
    }
    const pageSize = height - header - laneHeader - padding
    const reveal = (i: number) => {
      const row = items().at(i)
      const moreButtonNode = button()
      const top = corner(element).y + header + laneHeader
      const origin = corner(node).y - top
      const start =
        i < 0 && moreButtonNode
          ? corner(moreButtonNode).y - top
          : origin + (row?.start ?? 0)
      const end = i < 0 ? start + laneHeader : origin + (row?.end ?? 0)
      if (start < 0 || end > pageSize)
        session.drag.scrollY(start < 0 ? start : end - pageSize)
    }
    session.ports.set(key, {
      reveal,
      midpoint,
      at: (y) => neighbor(items(), y),
      page: (i, d) => neighbor(items(), midpoint(i) + d * pageSize),
    })
    session.drag.tracks.set(key, {
      node,
      items,
      shown: size,
      width,
      height: () =>
        (items().at(-1)?.end ?? 0) + (size < count ? laneHeader : 0),
      scroll: session.drag.scrollY,
    })
    onReady(list)
    return () => {
      session.ports.delete(key)
      session.drag.tracks.delete(key)
    }
  })
  function focus() {
    enter(
      current && current.index >= 0
        ? current
        : { ...list, index: 0, id: board.getCard(list, 0)?.id },
    )
  }
  function focusMore() {
    enter(moreButton(list))
  }
  function expand() {
    showMore(list)
  }
  const more =
    size > 0 && size < count ? (
      <BoardMore
        label={board.labels.showMore(Math.min(nextBatch, count - size))}
        active={isMore(current)}
        ref={attachMore}
        focusRef={bind(session, focusKey(moreButton(list)))}
        returnRef={board.focusRef}
        onFocus={focusMore}
        onBlur={leave}
        onClick={expand}
      />
    ) : undefined
  const label = [column.title, lane.title, board.labels.count(count)].join(' ')
  return (
    <BoardCell
      ref={attachContainer}
      column={cellColumn(column, count)}
      label={label}
      labels={board.labels}
      active={index >= 0}
      activeDescendant={index >= 0 ? prefix + String(index) : undefined}
      focusRef={bind(session, key)}
      returnRef={board.focusRef}
      onFocus={focus}
      onBlur={leave}
      forbidden={drag.forbidden(column.id) || drag.forbiddenLane(lane.id)}
      more={more}
    >
      <CardList
        flow
        board={board}
        drag={drag}
        active={index}
        selected={selected}
        busy={busy}
        press={press}
        list={list}
        prefix={prefix}
        count={count}
        items={flowItems(size, estimate)}
        read={(i) => board.getCard(list, i)}
        measure={measure}
      />
      <BoardSpace ref={finish} horizontal={false} />
    </BoardCell>
  )
}

function actions(initial: Layout) {
  let current = initial
  return {
    update(next: Layout) {
      current = next
    },
    focus(id: string) {
      const columnId = current.active?.columnId ?? current.board.columns[0]?.id
      if (columnId !== undefined)
        current.enter(laneHeader({ columnId, laneId: id }))
    },
    add(id: string) {
      current.board.onAdd?.({ laneId: id })
    },
    toggle(id: string) {
      current.toggle(id)
    },
  }
}

const Lane = memo(function Lane({
  lane,
  index,
  axis,
  session,
  items,
  gap,
  columns,
  labels,
  active,
  opened,
  returnRef,
  forbidden,
  leave,
  commands,
  current,
  addable,
}: {
  lane: BoardLane
  index: number
  axis: WindowAxis
  session: Session
  items: readonly WindowItem[]
  gap: number
  columns: readonly BoardColumn[]
  labels: Layout['board']['labels']
  active: boolean
  opened: boolean
  returnRef: Layout['board']['focusRef']
  forbidden: boolean
  leave: () => void
  commands: ReturnType<typeof actions>
  addable: boolean
  current: boolean
}) {
  function attach(node: HTMLDivElement | null) {
    if (node) session.drag.lanes.set(lane.id, node)
    else session.drag.lanes.delete(lane.id)
    axis.measureElement(node)
  }
  function focus() {
    commands.focus(lane.id)
  }
  function toggle() {
    focus()
    commands.toggle(lane.id)
  }
  function add() {
    commands.add(lane.id)
  }
  function cell(item: WindowItem, i: number) {
    const column = columns.at(item.index)
    if (!column) return
    const previous = i ? items.at(i - 1) : undefined
    const space = item.start - (previous?.end ?? 0)
    return (
      <Fragment key={column.id}>
        {space > 0 && <Space horizontal size={space - gap} />}
        <Cell lane={lane} column={column} />
      </Fragment>
    )
  }
  return (
    <BoardLaneFrame
      ref={attach}
      index={index}
      lane={lane}
      labels={labels}
      active={active}
      current={current}
      forbidden={forbidden}
      focusRef={bind(session, laneFocusKey(lane.id))}
      returnRef={returnRef}
      opened={opened}
      onFocus={focus}
      onBlur={leave}
      onToggle={toggle}
      onAdd={addable ? add : undefined}
    >
      {!lane.collapsed && items.map(cell)}
    </BoardLaneFrame>
  )
})

export function laneReports() {
  let previous = new Map<
    string,
    { list: BoardList; start: number; end: number }
  >()
  return (
    layout: Pick<
      Layout,
      'board' | 'items' | 'lanes' | 'limits' | 'sourceReport'
    >,
    view: Pick<WindowSnapshot, 'range' | 'count' | 'items'>,
  ) => {
    const empty = layout.lanes.length === 0
    if (!empty && (!view.range || view.count !== layout.lanes.length))
      return false
    const rows = empty ? [] : view.items
    const { board, sourceReport, limits } = layout
    const next = new Map<
      string,
      { list: BoardList; start: number; end: number }
    >()
    for (const row of rows) {
      const lane = layout.lanes.at(row.index)
      if (!lane || lane.collapsed) continue
      for (const item of layout.items) {
        const col = board.columns.at(item.index)
        if (!col || col.collapsed) continue
        const list = { laneId: lane.id, columnId: col.id }
        const count = lane.counts.get(col.id) ?? 0
        const size = Math.min(count, shown(count, list, limits) + 2)
        const key = listKey(list)
        const range = board.sourceRange?.(list, 0, size)
        const start = range?.first ?? 0
        const end = range?.last ?? size
        next.set(key, { list, start, end })
        if (
          previous.get(key)?.end !== end ||
          previous.get(key)?.start !== start
        )
          sourceReport(list, start, end)
      }
    }
    for (const [key, { list, end }] of previous)
      if (end && !next.has(key)) sourceReport(list, 0, 0)
    previous = next
    return !empty
  }
}

export function Lanes(layout: Layout) {
  const {
    session,
    lanes,
    active,
    element,
    height,
    header,
    laneHeader,
    estimate,
    inset,
    padding,
    revision,
  } = layout
  const [commands] = useState(() => actions(layout))
  useLayoutEffect(() => {
    commands.update(layout)
  })
  const [report] = useState(laneReports)
  const current = lanes.findIndex((l) => l.id === active?.laneId)
  function estimateLane(i: number) {
    const lane = lanes.at(i)
    const max =
      lane && !lane.collapsed ? Math.max(0, ...lane.counts.values()) : 0
    return laneHeader + inset + Math.min(firstBatch, max) * estimate
  }
  const identity = JSON.stringify(lanes.map((l) => l.id))
  const { axis, view, restorePosition } = useWindow(
    element,
    lanes.length,
    current,
    estimateLane,
    1,
    laneHeader && header ? height - header : 0,
    false,
    revision + identity,
    undefined,
    undefined,
    padding,
    { start: 0, preserveAnchor: false },
  )
  const { node: origin, attach } = useObservedRef<HTMLDivElement>()
  const [preserve] = useState(laneAnchor)
  useLayoutEffect(() => {
    if (!element || !origin) return
    session.drag.bindScroll((delta) => {
      axis.scrollToOffset(corner(element).y - corner(origin).y + delta)
    })
    return () => {
      session.drag.bindScroll()
    }
  }, [session, axis, origin, element])
  useLayoutEffect(() => {
    if (!report(layout, view)) return
    if (origin && element)
      preserve(
        layout,
        view.items,
        corner(element).y,
        corner(origin).y,
        restorePosition,
      )
    const request = session.requested()
    if (
      request &&
      active &&
      sameList(request, active) &&
      request.index === active.index &&
      request.part === active.part
    ) {
      const node = session.drag.lanes.get(request.laneId ?? '')
      if (
        node &&
        element &&
        (request.part === 'lane' || session.ports.has(listKey(request)))
      ) {
        session.request()
        layout.restore()
        if (request.part === 'lane') {
          const start = corner(node).y - corner(element).y - header
          if (start < 0 || start + laneHeader > height - header - padding)
            session.drag.scrollY(start)
        } else session.ports.get(listKey(request))?.reveal(request.index)
      }
    }
    session.drag.refresh()
  })
  function row(item: WindowItem, i: number) {
    const lane = lanes.at(item.index)
    if (!lane) return
    const space = item.start - (i ? (view.items.at(i - 1)?.end ?? 0) : 0)
    return (
      <Fragment key={lane.id}>
        {space > 0 && <Space size={space} />}
        <Lane
          lane={lane}
          index={item.index}
          axis={axis}
          commands={commands}
          current={active?.laneId === lane.id}
          session={session}
          items={layout.items}
          gap={layout.gap}
          columns={layout.board.columns}
          labels={layout.board.labels}
          active={isHeader(active, lane)}
          opened={isHeader(layout.opened, lane)}
          returnRef={layout.board.focusRef}
          forbidden={layout.drag.forbiddenLane(lane.id)}
          leave={layout.leave}
          addable={!!layout.board.onAdd}
        />
      </Fragment>
    )
  }
  return (
    <>
      <BoardSpace horizontal={false} ref={attach} />
      <Headings layout={layout} />
      <cells.Provider value={layout}>{view.items.map(row)}</cells.Provider>
      <Space size={view.totalSize - (view.items.at(-1)?.end ?? 0)} />
    </>
  )
}

// Resize reports arrive after normal flow has already moved the reading lane.
// Compare content coordinates so native scrolling itself never triggers a correction.
function laneAnchor() {
  let previous = new Map<string, { start: number; end: number }>()
  return (
    layout: Layout,
    items: readonly WindowItem[],
    top: number,
    origin: number,
    restore: ReturnType<typeof useWindow>['restorePosition'],
  ) => {
    const next = new Map<string, { start: number; end: number }>()
    for (const item of items) {
      const lane = layout.lanes.at(item.index)
      if (!lane) continue
      const node = layout.session.drag.lanes.get(lane.id)
      if (!node) continue
      const start = corner(node).y - origin - layout.header
      next.set(lane.id, { start, end: start + item.size })
    }
    const offset = top - origin
    if (offset > 0) {
      for (const [id, old] of previous) {
        if (
          old.end <= offset ||
          old.start >= offset + layout.height - layout.header
        )
          continue
        const row = next.get(id)
        if (!row) {
          const index = layout.lanes.findIndex((l) => l.id === id)
          if (index < 0) continue
          restore({ index, top: old.start - offset })
        } else if (row.start !== old.start)
          restore({ offset: offset + row.start - old.start })
        break
      }
    }
    previous = next
  }
}
