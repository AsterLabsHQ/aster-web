import {
  memo,
  useCallback,
  useId,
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
  BoardColumnFrame,
  BoardOption,
  BoardTrack,
  BulkBar,
  useDensity,
} from '@aster/ui'
import { activeAt, reconcileActive, selectRange, type Active } from './model'
import type { Density } from '@aster/tokens'
import { neighbor, extraCards, rangeReporter } from './windows'
import type { BoardProps, BoardCard, BoardColumn } from './types'

type Press = 'open' | 'toggle' | 'extend'
type CardAction = (column: BoardColumn, index: number, mode: Press) => void

function focusState() {
  let inside = false
  return {
    enter() {
      inside = true
    },
    leave: () => {
      inside = false
    },
    inside: () => inside,
  }
}

function createSession() {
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
      onPress={activate}
    />
  )
})

type ColumnProps = {
  board: BoardProps
  column: BoardColumn
  session: Session
  estimate: number
  padding: number
  active: number
  current: boolean
  visible: boolean
  selected: boolean
  press: CardAction
  revision: string
}

function Cards({
  board,
  column,
  session,
  estimate,
  padding,
  active,
  visible,
  selected,
  press,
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
  const { getCard, getCardId, selection, onRangeChange, resultKey } = board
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
  const { view, axis, offsets } = useWindow(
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
    if (restore !== undefined && active >= 0) axis.scrollToIndex(active)
    else if (restore !== undefined && restore > 0) {
      axis.scrollToOffset(restore)
      if ((view.range?.startIndex ?? 0) === 0 && restore >= height) return
    }
    for (const item of view.items) memory.sizes.set(item.index, item.size)
    session.report(id, visible ? view.range : null, count, onRangeChange)
  }, [
    view,
    count,
    session,
    id,
    memory,
    visible,
    onRangeChange,
    initialOffset,
    active,
    height,
    axis,
  ])
  useLayoutEffect(() => {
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
      at: (y: number) => neighbor(view.items, y + offsets.getSnapshot()),
    }
    session.ports.set(id, port)
    return () => {
      session.ports.delete(id)
    }
  }, [axis, height, padding, id, session, offsets, view.items])
  function track(node: HTMLDivElement | null) {
    if (node) setGridHeight(node, view.totalSize)
  }
  function option(item: WindowItem) {
    const { index } = item
    if (index >= count) return null
    return (
      <Option
        key={index}
        count={count}
        measure={axis.measureElement}
        size={item.size}
        start={item.start - start}
        index={index}
        id={prefix + String(index)}
        card={cards.get(index)}
        selected={isSelected(selection, getCardId(id, index))}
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
          column={column}
          session={session}
          estimate={props.estimate}
          padding={props.padding}
          active={active}
          current={current}
          visible={props.visible}
          selected={props.selected}
          press={props.press}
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

function Result({
  board,
  focused,
}: {
  board: BoardProps
  focused: ReturnType<typeof focusState>
}) {
  const {
    columns,
    getCardId,
    locateCard,
    selection,
    onSelectionChange,
    bulkBar,
  } = board
  const [session] = useState(createSession)
  const [cursor, setCursor] = useState<Active>()
  const active = reconcileActive(cursor, columns, getCardId, locateCard)
  if (
    cursor?.id !== active?.id ||
    cursor?.index !== active?.index ||
    cursor?.columnId !== active?.columnId
  )
    setCursor(active)
  const current = columns.findIndex((c) => c.id === active?.columnId)

  const total = columns.reduce((sum, c) => sum + c.count, 0)
  const selected = selectedCount(selection, total) > 0
  const scroller = useObservedRef<HTMLDivElement>()
  const { width } = useRect(scroller.node)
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
  const { axis, view } = useWindow(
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
        session.report(column.id, null, column.count, board.onRangeChange)
    })
  }, [board.onRangeChange, columns, session, range])
  function reveal(target: Active, focus = true) {
    const index = columns.findIndex((column) => column.id === target.columnId)
    if (index < 0) return
    axis.scrollToIndex(index)
    if (focus) session.focus.get(target.columnId)?.()
    if (target.index >= 0)
      session.ports.get(target.columnId)?.reveal(target.index)
  }
  function move(target: Active) {
    focused.enter()
    setCursor(target)
    if (target.columnId === active?.columnId) reveal(target)
  }
  const restoreFocus = useEffectEvent(() => {
    if (focused.inside() && active) reveal(active)
  })
  const collapsedActive = columns.at(current)?.collapsed
  const retained = view.items.some((item) => item.index === current)
  useLayoutEffect(() => {
    restoreFocus()
  }, [
    active?.columnId,
    active?.index,
    active?.id,
    revision,
    current,
    view.count,
    view.totalSize,
    retained,
    collapsedActive,
  ])
  function enter(column: BoardColumn, header: boolean) {
    focused.enter()
    const target =
      active?.columnId === column.id ? active : activeAt(column, 0, getCardId)
    if (!header || column.collapsed || !column.count) {
      if (active?.columnId !== column.id) setCursor(target)
      reveal(target, false)
    }
  }
  function clear() {
    session.setAnchor()
    onSelectionChange(clearSelection())
  }
  function press(column: BoardColumn, index: number, mode: Press) {
    const target = activeAt(column, index, getCardId)
    if (target.id === undefined) return
    move(target)
    if (mode === 'extend') {
      const from = session.anchor() ?? active
      const location = from?.id === undefined ? undefined : locateCard(from.id)
      const valid =
        location &&
        location.columnId === from?.columnId &&
        location.index === from.index
          ? from
          : undefined
      session.setAnchor(valid?.columnId === target.columnId ? valid : target)
      onSelectionChange(
        selectRange(selection, session.anchor(), target, getCardId, total),
      )
    } else {
      session.setAnchor(target)
      if (mode === 'toggle')
        onSelectionChange(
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
  function keyDown(event: KeyboardEvent) {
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
        onSelectionChange(selectAll())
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
        next = session.ports.get(other.id)?.at(port?.midpoint(index) ?? 0) ?? 0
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
    const target = activeAt(destination, next, getCardId)
    if (
      event.shiftKey &&
      (event.key === 'ArrowUp' || event.key === 'ArrowDown')
    )
      press(destination, target.index, 'extend')
    else {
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
        onFocus={enter}
        onBlur={focused.leave}
      />
    )
  }
  return (
    <BoardFrame
      onKeyDown={keyDown}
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
