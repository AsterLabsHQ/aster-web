import {
  memo,
  useCallback,
  useId,
  useMemo,
  useEffectEvent,
  useLayoutEffect,
  useState,
  type KeyboardEvent,
} from 'react'
import {
  clearSelection,
  selectAll,
  setRows,
  selectedCount,
  isSelected,
  useSelectionRange,
  useWindow,
  useMountedRows,
  useObservedRef,
  useRect,
  setGridHeight,
  setRowY,
  setSpacerWidth,
  windowRange,
  type WindowAxis,
  type WindowItem,
} from '@aster/grid'
import {
  BoardFrame,
  BoardReturn,
  type BoardMoveMenu,
  BoardColumnFrame,
  BoardOption,
  BoardTrack,
  BulkBar,
  useDensity,
} from '@aster/ui'
import { activeAt, reconcileActive, cardInterval, type Active } from './model'
import type { Density } from '@aster/tokens'
import { neighbor, extraCards, rangeReporter, readingPosition } from './windows'
import type { BoardProps, BoardCard, BoardColumn } from './types'

import { dragStore } from './drag-store'
import { useDrag, type Submission } from './drag'
import { projectMoves, type Projection } from './moving'
type Press = 'open' | 'toggle' | 'extend'
type CardAction = (column: BoardColumn, index: number, mode: Press) => void

function focusState() {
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

function createSession() {
  let pending:
    | ({ columnId: string } & ({ height: number } | { index: number }))
    | undefined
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
type Session = ReturnType<typeof createSession>

const Option = memo(function Option({
  measure,
  size,
  start,
  index,
  id,
  count,
  card,
  selected,
  active,
  showCheckbox,
  loadingLabel,
  unassignedLabel,
  pending,
  dragging,
  moving,
  menu,
  press,
}: {
  size: number
  measure: WindowAxis['measureElement']
  start: number
  index: number
  id: string
  count: number
  card: BoardCard | undefined
  selected: boolean
  active: boolean
  showCheckbox: boolean
  loadingLabel: string
  unassignedLabel: string
  pending: boolean
  dragging: boolean
  moving: string | undefined
  menu: BoardMoveMenu | undefined
  press: (index: number, mode: Press) => void
}) {
  const loaded = card !== undefined
  function bind(element: HTMLDivElement | null) {
    if (element) {
      setRowY(element, start)
      if (!loaded) setGridHeight(element, size)
    }
    measure(loaded ? element : null)
  }
  function activate(mode: Press) {
    press(index, mode)
  }
  return (
    <BoardOption
      ref={bind}
      index={index}
      id={id}
      count={count}
      selected={selected}
      active={active}
      showCheckbox={showCheckbox}
      card={card}
      loadingLabel={loadingLabel}
      unassignedLabel={unassignedLabel}
      pending={pending}
      dragging={dragging}
      moving={moving}
      menu={menu}
      onPress={activate}
    />
  )
})

type ColumnProps = {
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
  onReady: (column: BoardColumn) => void
  press: CardAction
  revision: string
}

function Cards({
  board,
  sourceReport,
  drag,
  column,
  session,
  estimate,
  padding,
  active,
  visible,
  selected,
  press,
  busy,
  onReady,
  revision,
  element,
  start,
  height,
  prefix,
}: ColumnProps & {
  element: HTMLDivElement
  start: number
  height: number
  prefix: string
}) {
  const { id, count } = column
  const { getCard, selection, resultKey } = board
  const [action] = useState(() => {
    let current = press
    let owner = column
    return {
      update(next: CardAction, source: BoardColumn) {
        current = next
        owner = source
      },
      invoke: (index: number, mode: Press) => {
        current(owner, index, mode)
      },
    }
  })
  useLayoutEffect(() => {
    action.update(press, column)
  }, [action, press, column])
  const [memory] = useState(() => {
    const saved = session.saved.get(id)
    let offset = 0
    return saved?.revision === revision
      ? saved
      : {
          offset: () => offset,
          remember(value: number) {
            offset = value
          },
          sizes: new Map<number, number>(),
          revision,
        }
  })
  const [preserve] = useState(readingPosition)
  const { view, axis, offsets, restorePosition } = useWindow(
    element,
    count,
    active,
    (index) => memory.sizes.get(index) ?? estimate,
    extraCards,
    height,
    false,
    revision,
    memory.remember,
    undefined,
    padding,
    { start, preserveAnchor: true },
  )
  const read = useCallback((index: number) => getCard(id, index), [getCard, id])
  const cards = useMountedRows(
    view.items,
    count,
    read,
    resultKey,
    revision,
    active,
  )
  useLayoutEffect(() => {
    if (view.count !== count) return
    preserve(
      id,
      { items: view.items, cards, count, source: getCard },
      offsets.getSnapshot(),
      height,
      board.locateCard,
      restorePosition,
    )
  }, [
    preserve,
    view,
    count,
    id,
    cards,
    getCard,
    offsets,
    height,
    board.locateCard,
    restorePosition,
  ])
  const [initialOffset] = useState(() => {
    let pending = true
    return () => {
      if (!pending) return
      pending = false
      return memory.offset()
    }
  })
  useLayoutEffect(() => {
    session.saved.set(id, memory)
    if (view.count !== count) return
    const restore = initialOffset()
    if (restore !== undefined && restore > 0) {
      axis.scrollToOffset(restore)
      if ((view.range?.startIndex ?? 0) === 0 && restore >= height) return
    }
    for (const item of view.items) memory.sizes.set(item.index, item.size)
    session.report(
      id,
      visible ? view.range : null,
      count,
      sourceReport,
      board.sourceRange,
    )
  }, [
    view,
    count,
    session,
    id,
    memory,
    visible,
    sourceReport,
    board.sourceRange,
    initialOffset,
    height,
    axis,
  ])
  useLayoutEffect(() => {
    if (!view.range || view.count !== count) return
    const first = axis.indexAt(memory.offset())
    if (first !== undefined && first > view.range.endIndex) return
    const port = {
      page: (index: number, direction: number) => {
        const item = view.items.find((row) => row.index === index)
        if (!item) return index
        return (
          axis.indexAt(
            (item.start + item.end) / 2 + direction * (height - padding),
          ) ?? index
        )
      },
      reveal: (index: number) => {
        axis.scrollToIndex(index)
      },
      midpoint: (index: number) => {
        const item = view.items.find((row) => row.index === index)
        return item ? (item.start + item.end) / 2 - offsets.getSnapshot() : 0
      },
      at: (y: number) => neighbor(view.items, y + memory.offset()),
    }
    session.ports.set(id, port)
    onReady(column)
    return () => {
      session.ports.delete(id)
    }
  }, [
    axis,
    height,
    padding,
    id,
    session,
    offsets,
    view,
    count,
    memory,
    column,
    onReady,
  ])
  const trackRef = useObservedRef<HTMLDivElement>()
  const { width: listWidth } = useRect(trackRef.node)
  function track(node: HTMLDivElement | null) {
    trackRef.attach(node)
    if (node) {
      setGridHeight(node, view.totalSize)
      session.drag.tracks.set(id, {
        node,
        items: view.items,
        width: listWidth,
        scroll(delta) {
          axis.scrollToOffset(offsets.getSnapshot() + delta)
        },
      })
    } else session.drag.tracks.delete(id)
  }
  useLayoutEffect(() => {
    session.drag.refresh()
  }, [session, view, listWidth])
  function option(item: WindowItem) {
    const { index } = item
    if (index >= count) return null
    const card = cards.get(index)
    return (
      <Option
        key={index}
        count={count}
        measure={axis.measureElement}
        size={item.size}
        start={item.start - start}
        index={index}
        id={prefix + String(index)}
        card={card}
        selected={!!card && isSelected(selection, card.id)}
        pending={!!card && busy === card.id}
        dragging={!!card && drag.dragging?.has(card.id) === true}
        moving={
          card && board.pending?.has(card.id) === true
            ? board.moving?.labels.pending
            : undefined
        }
        menu={card && drag.menuId === card.id ? drag.menu : undefined}
        unassignedLabel={board.labels.unassigned}
        active={index === active}
        showCheckbox={selected}
        loadingLabel={board.labels.loading}
        press={action.invoke}
      />
    )
  }
  return <BoardTrack ref={track}>{view.items.map(option)}</BoardTrack>
}

function Column(
  props: ColumnProps & {
    x: number
    onFocus: (column: BoardColumn, header: boolean) => void
    onBlur: () => void
  },
) {
  const { board, column, session, x, active, current, revision } = props
  const scroll = useObservedRef<HTMLDivElement>()
  const { height } = useRect(scroll.node)
  const prefix = useId()
  const { id } = column
  function targetRef(node: HTMLElement | null) {
    if (node) session.drag.columns.set(id, node)
    else session.drag.columns.delete(id)
  }
  function bindFocus(focus: (() => void) | null) {
    if (focus) session.focus.set(id, focus)
    else session.focus.delete(id)
  }
  function enter(header: boolean) {
    props.onFocus(column, header)
  }
  function toggle() {
    props.onFocus(column, false)
    board.onColumnToggle(id)
  }
  function add() {
    board.onAdd?.(id)
  }
  function position(node: HTMLDivElement | null) {
    if (node) setSpacerWidth(node, x)
  }
  return (
    <BoardColumnFrame
      ref={position}
      targetRef={targetRef}
      forbidden={props.drag.forbidden(id)}
      column={column}
      scrollRef={scroll.attach}
      focusRef={bindFocus}
      active={current}
      activeDescendant={active < 0 ? undefined : prefix + String(active)}
      labels={board.labels}
      onFocus={enter}
      onBlur={props.onBlur}
      onAdd={board.onAdd ? add : undefined}
      onToggle={toggle}
    >
      {!column.collapsed && scroll.node && height > 0 && (
        <Cards
          key={revision}
          board={board}
          drag={props.drag}
          sourceReport={props.sourceReport}
          column={column}
          session={session}
          estimate={props.estimate}
          padding={props.padding}
          active={active}
          current={current}
          visible={props.visible}
          selected={props.selected}
          press={props.press}
          busy={props.busy}
          onReady={props.onReady}
          revision={revision}
          element={scroll.node}
          start={0}
          height={height}
          prefix={prefix}
        />
      )}
    </BoardColumnFrame>
  )
}

function useProbe() {
  const { attach, node } = useObservedRef<HTMLDivElement>()
  return { attach, ...useRect(node) }
}

type Box = { x: number; y: number; width: number }

function submission(next: Submission, id: number) {
  let box: Box | undefined
  return {
    ...next,
    id,
    remember(value: Box | undefined) {
      box = value
    },
    position: () => box,
  }
}

type Request = ReturnType<typeof submission>
type Queue = {
  waiting: readonly Request[]
  answers: readonly { request: Request; result: 'accepted' | 'refused' }[]
}

function useMoves(source: BoardProps) {
  const [identity] = useState(() => {
    let id = 0
    return () => ++id
  })
  const [queue, setQueue] = useState<Queue>({ waiting: [], answers: [] })
  const [returned, setReturned] = useState<readonly Request[]>([])
  const [message, announce] = useState('')
  const [reveal, setReveal] = useState<{ card: BoardCard }>()
  const { waiting, answers } = queue
  const board = useMemo(() => projectMoves(source, waiting), [source, waiting])
  function submit(next: Submission) {
    const moving = source.moving
    if (!moving) return
    const request = submission(next, identity())
    if (next.menu) setReveal({ card: request.card })
    announce('')
    setQueue((previous) => ({
      ...previous,
      waiting: [...previous.waiting, request],
    }))
    moving.onMove(next.move, (result) => {
      setQueue((previous) => {
        if (!previous.waiting.includes(request)) return previous
        return {
          waiting: previous.waiting.filter((item) => item !== request),
          answers: [...previous.answers, { request, result }],
        }
      })
    })
  }
  if (answers.length) {
    const messages: string[] = []
    const refused: Request[] = []
    for (const { request, result } of answers) {
      if (request.menu) setReveal({ card: request.card })
      if (result === 'refused') refused.push(request)
      else {
        const destination = board.columns.find(
          (c) => c.id === request.move.toColumn,
        )
        if (destination && board.moving)
          messages.push(
            board.moving.labels.moved(request.card.key, destination.title),
          )
      }
    }
    if (refused.length) setReturned([...returned, ...refused])
    announce(messages.join(' '))
    setQueue({ waiting, answers: [] })
  }
  const finish = useCallback((request: Request) => {
    setReturned((previous) => previous.filter((item) => item !== request))
  }, [])
  return { board, waiting, reveal, submit, returned, message, finish }
}

function Result({
  board: source,
  focused,
}: {
  board: BoardProps
  focused: ReturnType<typeof focusState>
}) {
  const moves = useMoves(source)
  const { board, waiting, returned, message } = moves
  const {
    columns,
    getCard,
    locateCard,
    selection,
    onSelectionChange,
    bulkBar,
  } = board
  const [session] = useState(createSession)
  const [cursor, setCursor] = useState<Active>()
  const active = reconcileActive(cursor, columns, getCard, locateCard)
  if (
    cursor?.id !== active?.id ||
    cursor?.index !== active?.index ||
    cursor?.columnId !== active?.columnId
  )
    setCursor(active)
  const current = columns.findIndex((c) => c.id === active?.columnId)

  const total = columns.reduce((sum, c) => sum + c.count, 0)
  const { busy, change, select } = useSelectionRange({
    selection,
    itemCount: total,
    resultKey: board.resultKey,
    onSelectionChange,
  })
  const selected = selectedCount(selection, total) > 0
  const scroller = useObservedRef<HTMLDivElement>()
  const { width, height } = useRect(scroller.node)
  const gap = useProbe()
  const heading = useProbe()
  const expanded = useProbe()
  const collapsed = useProbe()
  const estimate = useProbe()
  const inset = useProbe()
  const bulk = useProbe()
  const density: Density = useDensity()
  const revision = JSON.stringify([density, estimate.height, expanded.width])
  const layout = columns.map((c) =>
    c.collapsed ? collapsed.width : expanded.width,
  )
  const ready =
    expanded.width > 0 &&
    collapsed.width > 0 &&
    estimate.height > 0 &&
    inset.width > 0 &&
    expanded.height > 0
  const { axis, view, offsets } = useWindow(
    scroller.node,
    columns.length,
    current,
    (index) => layout.at(index) ?? 0,
    1,
    ready ? width : 0,
    true,
    layout.join('/'),
    undefined,
    undefined,
    inset.width - expanded.height,
    { start: 0, inset: inset.width },
  )
  const range =
    view.range && view.count === columns.length
      ? windowRange(view.range, columns.length, 1)
      : undefined
  useLayoutEffect(() => {
    if (!range) return
    columns.forEach((column, index) => {
      if (
        column.collapsed ||
        column.count === 0 ||
        index < range.start ||
        index >= range.end
      )
        session.report(
          column.id,
          null,
          column.count,
          source.onRangeChange,
          board.sourceRange,
        )
    })
  }, [source.onRangeChange, board.sourceRange, columns, session, range])
  function reveal(target: Active) {
    const index = columns.findIndex((column) => column.id === target.columnId)
    if (index < 0) return
    axis.scrollToIndex(index)
    if (target.index < 0) return
    const port = session.ports.get(target.columnId)
    if (port) port.reveal(target.index)
    else session.defer({ columnId: target.columnId, index: target.index })
  }
  function move(target: Active) {
    session.defer()
    focused.enter()
    setCursor(target)
    reveal(target)
    focused.restore(session.focus.get(target.columnId))
  }
  function onReady(column: BoardColumn) {
    const pending = session.pending()
    if (pending?.columnId !== column.id) return
    const port = session.ports.get(column.id)
    if (!port) return
    session.defer()
    if ('index' in pending) port.reveal(pending.index)
    else move(activeAt(column, port.at(pending.height), getCard))
  }
  const restoreFocus = useEffectEvent(() => {
    if (active) focused.restore(session.focus.get(active.columnId))
  })
  const header = active?.index === -1
  const retained = view.items.some((item) => item.index === current)
  const collapsedActive = columns.at(current)?.collapsed
  useLayoutEffect(() => {
    restoreFocus()
  }, [active?.columnId, header, retained, collapsedActive])
  function enter(column: BoardColumn, header: boolean) {
    focused.enter()
    if (focused.restoring()) return
    const target =
      active?.columnId === column.id ? active : activeAt(column, 0, getCard)
    if (!header || column.collapsed || !column.count) {
      if (active?.columnId !== column.id) setCursor(target)
      reveal(target)
    }
  }
  function clear() {
    session.setAnchor()
    change(clearSelection())
  }
  function press(column: BoardColumn, index: number, mode: Press) {
    const target = activeAt(column, index, getCard)
    if (target.id === undefined) return
    move(target)
    if (mode === 'extend') {
      const from = session.anchor() ?? active
      const location = from?.id === undefined ? undefined : locateCard(from.id)
      const candidate = location ? { ...location, id: from?.id } : from
      const available =
        candidate?.columnId === column.id &&
        candidate.index >= 0 &&
        candidate.index < column.count
      const loaded = available ? getCard(column.id, candidate.index) : undefined
      const anchor =
        available && (!loaded || loaded.id === candidate.id)
          ? candidate
          : target
      session.setAnchor(anchor)
      select(
        cardInterval(anchor, target, getCard),
        target.id,
        true,
        (start, end, signal) => board.cardIds(column.id, start, end, signal),
      )
    } else {
      session.setAnchor(target)
      if (mode === 'toggle')
        change(
          setRows(
            selection,
            [target.id],
            !isSelected(selection, target.id),
            total,
          ),
        )
      else board.onOpen(target.id)
    }
  }
  function focusCard(target: Active, show: boolean) {
    if (show) {
      session.setAnchor(target)
      move(target)
      return
    }
    focused.enter()
    setCursor(target)
    focused.restore(session.focus.get(target.columnId))
  }
  function submit(next: Submission) {
    if (next.menu) focused.enter()
    moves.submit(next)
  }
  const { gesture, overlay, ...drag } = useDrag(
    session.drag,
    board,
    {
      node: scroller.node,
      width,
      height,
      expanded: expanded.width - expanded.height,
      collapsed: collapsed.width - expanded.height,
      header: heading.height,
      gap: gap.height,
      axis,
      offsets,
    },
    focusCard,
    submit,
  )
  const restoreMoved = useEffectEvent((card: BoardCard) => {
    const at = board.locateCard(card.id)
    if (at && focused.inside() && active?.id === card.id) {
      focused.restore(session.focus.get(at.columnId))
      reveal({ ...at, id: card.id })
    }
  })
  useLayoutEffect(() => {
    if (moves.reveal) restoreMoved(moves.reveal.card)
  }, [moves.reveal])
  useLayoutEffect(() => {
    for (const item of waiting)
      item.remember(session.drag.position(item.card.id, board))
  }, [waiting, session, board])
  function returning(item: Request) {
    function locate(start: boolean) {
      return start
        ? item.position()
        : session.drag.position(item.card.id, board)
    }
    function widthRef(element: HTMLDivElement | null) {
      if (element) setSpacerWidth(element, item.position()?.width ?? 0)
    }
    function finish() {
      moves.finish(item)
    }
    return (
      <BoardReturn
        key={item.id}
        card={item.card}
        selected={isSelected(selection, item.card.id)}
        unassignedLabel={board.labels.unassigned}
        locate={locate}
        widthRef={widthRef}
        onFinish={finish}
      />
    )
  }
  function keyDown(event: KeyboardEvent) {
    if (
      (event.key === 'Escape' ||
        (!event.metaKey && !event.ctrlKey && !event.shiftKey)) &&
      drag.key(
        event.key,
        event.altKey,
        active && active.index >= 0
          ? getCard(active.columnId, active.index)
          : undefined,
      )
    ) {
      event.preventDefault()
      return
    }
    const column = columns.at(current)
    if (!active || !column || event.altKey) return
    const { index, columnId } = active
    const port = session.ports.get(columnId)
    const ctrl = event.ctrlKey || event.metaKey
    let next = index
    let destination = column
    switch (event.key) {
      case 'Escape':
        event.preventDefault()
        clear()
        return
      case 'a':
      case 'A':
        if (!ctrl) return
        event.preventDefault()
        change(selectAll())
        return
      case 'Enter':
      case ' ':
        if (index < 0) return
        event.preventDefault()
        press(column, index, event.key === ' ' ? 'toggle' : 'open')
        return
      case 'Home':
        if (ctrl) destination = columns[0] ?? column
        next = 0
        break
      case 'End':
        if (ctrl) destination = columns.at(-1) ?? column
        next = destination.count - 1
        break
      case 'ArrowUp':
        next--
        break
      case 'ArrowDown':
        next++
        break
      case 'ArrowLeft':
      case 'ArrowRight': {
        const nextColumn = current + (event.key === 'ArrowRight' ? 1 : -1)
        const other = nextColumn < 0 ? undefined : columns.at(nextColumn)
        if (!other) return
        destination = other
        const height = port?.midpoint(index) ?? 0
        const mounted = session.ports.get(other.id)
        if (!mounted && other.count > 0 && !other.collapsed) {
          event.preventDefault()
          session.setAnchor()
          session.defer({ columnId: other.id, height })
          axis.scrollToIndex(nextColumn)
          return
        }
        next = mounted ? mounted.at(height) : 0
        break
      }
      case 'PageUp':
      case 'PageDown': {
        if (!port) return
        const direction = event.key === 'PageUp' ? -1 : 1
        next = port.page(index, direction)
        break
      }
      default:
        return
    }
    event.preventDefault()
    const target = activeAt(destination, next, getCard)
    if (
      event.shiftKey &&
      (event.key === 'ArrowUp' || event.key === 'ArrowDown')
    ) {
      if (active.id === undefined || target.id === undefined) {
        reveal(active)
        return
      }
      if (!session.anchor()) session.setAnchor(active)
      move(target)
      change(setRows(selection, [active.id, target.id], true, total))
    } else {
      session.setAnchor()
      move(target)
    }
  }
  function track(node: HTMLDivElement | null) {
    if (node) setSpacerWidth(node, view.totalSize)
  }
  function returnToBoard() {
    if (active) move(active)
  }
  function renderColumn(item: WindowItem) {
    if (!range) return null
    const column = columns.at(item.index)
    if (!column) return null
    const isCurrent = current === item.index
    return (
      <Column
        key={column.id}
        board={board}
        sourceReport={source.onRangeChange}
        drag={drag}
        column={column}
        session={session}
        current={isCurrent}
        active={isCurrent && active ? active.index : -1}
        visible={item.index >= range.start && item.index < range.end}
        selected={selected}
        x={item.start}
        padding={bulk.height}
        estimate={estimate.height}
        revision={revision}
        press={press}
        onReady={onReady}
        busy={busy}
        onFocus={enter}
        onBlur={focused.leave}
      />
    )
  }
  return (
    <BoardFrame
      onKeyDown={keyDown}
      gesture={gesture}
      gapRef={gap.attach}
      headerRef={heading.attach}
      overlay={
        <>
          {overlay}
          {returned.map(returning)}
        </>
      }
      announcement={message}
      label={board.label}
      ref={scroller.attach}
      trackRef={track}
      expandedRef={expanded.attach}
      collapsedRef={collapsed.attach}
      insetRef={inset.attach}
      estimateRef={estimate.attach}
      bulkProbe={bulkBar ? bulk.attach : undefined}
      bulk={
        bulkBar && (
          <BulkBar
            bar={bulkBar}
            open={selected}
            onClear={clear}
            onReturn={returnToBoard}
          />
        )
      }
    >
      {range && view.items.map(renderColumn)}
    </BoardFrame>
  )
}

export function Board(props: BoardProps) {
  const [focused] = useState(focusState)
  return <Result key={props.resultKey} board={props} focused={focused} />
}
