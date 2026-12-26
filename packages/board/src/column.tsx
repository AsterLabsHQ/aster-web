import {
  useCallback,
  useId,
  useLayoutEffect,
  useState,
  type MouseEvent,
} from 'react'
import {
  useObservedRef,
  useRect,
  useWindow,
  useMountedRows,
  setSpacerWidth,
  setGridHeight,
} from '@aster/grid'
import { BoardColumnFrame, BoardTrack } from '@aster/ui'
import type { BoardColumn } from './types'
import { neighbor, extraCards, readingPosition } from './windows'
import type { ColumnProps } from './session'
import { CardList } from './card-list'
import { boardList, listKey } from './lists'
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
  height,
  prefix,
}: ColumnProps & {
  element: HTMLDivElement
  height: number
  prefix: string
}) {
  const { id, count } = column
  const { getCard, locateCard, resultKey } = board
  const key = listKey(boardList(id))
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
    { start: 0, preserveAnchor: true },
  )
  const read = useCallback(
    (index: number) => getCard(boardList(id), index),
    [getCard, id],
  )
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
      (cardId) => locateCard(cardId, boardList(id)),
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
    locateCard,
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
    session.ports.set(key, port)
    onReady(boardList(id))
    return () => {
      session.ports.delete(key)
    }
  }, [
    axis,
    key,
    height,
    padding,
    id,
    session,
    offsets,
    view,
    count,
    memory,
    onReady,
  ])
  const trackRef = useObservedRef<HTMLDivElement>()
  const { width: listWidth } = useRect(trackRef.node)
  function track(node: HTMLDivElement | null) {
    trackRef.attach(node)
    if (node) {
      setGridHeight(node, view.totalSize)
      session.drag.tracks.set(key, {
        node,
        items: () => view.items,
        height: () => height,
        shown: count,
        width: listWidth,
        scroll(delta) {
          axis.scrollToOffset(offsets.getSnapshot() + delta)
        },
      })
    } else session.drag.tracks.delete(key)
  }
  useLayoutEffect(() => {
    session.drag.refresh()
  }, [session, view, listWidth])

  return (
    <BoardTrack ref={track}>
      <CardList
        board={board}
        drag={drag}
        active={active}
        selected={selected}
        busy={busy}
        press={press}
        list={boardList(id)}
        prefix={prefix}
        count={count}
        items={view.items}
        read={(i) => cards.get(i)}
        measure={axis.measureElement}
      />
    </BoardTrack>
  )
}
export function Column(
  props: ColumnProps & {
    opened: boolean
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
  const key = listKey(boardList(id))
  function targetRef(node: HTMLElement | null) {
    if (node) session.drag.columns.set(id, node)
    else session.drag.columns.delete(id)
  }
  function bindFocus(focus: (() => void) | null) {
    if (focus) session.focus.set(key, focus)
    else session.focus.delete(key)
  }
  function enter(header: boolean) {
    props.onFocus(column, header)
  }
  function toggle() {
    props.onFocus(column, false)
    board.onColumnToggle(id)
  }
  function add(event: MouseEvent<HTMLElement>) {
    board.onAdd?.(boardList(id), { current: event.currentTarget })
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
      returnRef={board.focusRef}
      opened={props.opened}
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
          height={height}
          prefix={prefix}
        />
      )}
    </BoardColumnFrame>
  )
}
