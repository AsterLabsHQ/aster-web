import {
  useCallback,
  useMemo,
  useReducer,
  useEffectEvent,
  useLayoutEffect,
  useState,
  type KeyboardEvent,
} from 'react'
import {
  clearSelection,
  createOpenedTracker,
  selectAll,
  setRows,
  selectedCount,
  isSelected,
  useSelectionRange,
  useWindow,
  useObservedRef,
  useRect,
  setSpacerWidth,
  windowRange,
  type WindowItem,
} from '@aster/grid'
import { BoardFrame, BoardReturn, BulkBar, useDensity } from '@aster/ui'
import { cardInterval, type Active } from './model'
import type { Density } from '@aster/tokens'
import {
  navigation,
  focusKey,
  moveFocus,
  includeCard,
  nextBatch,
} from './navigation'
import { itemCount, listKey, listOf, sameList } from './lists'
import { Column } from './column'
import { Lanes } from './lanes'
import { createSession, focusState, type Press } from './session'
import type { BoardProps, BoardColumn, BoardList } from './types'

import { useDrag, type Submission } from './drag'
import { commonOrigin, projectMoves } from './moving'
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
  reveal?: { id: string } | undefined
  waiting: readonly Request[]
  answers: readonly { request: Request; result: 'accepted' | 'refused' }[]
}

function createIdentity() {
  let id = 0
  return () => ++id
}

function useMoves(source: BoardProps, activeId: string | undefined) {
  const [identity] = useState(createIdentity)
  const [queue, setQueue] = useState<Queue>({ waiting: [], answers: [] })
  const [returned, setReturned] = useState<readonly Request[]>([])
  const [message, announce] = useState('')
  const { waiting, answers } = queue
  const board = useMemo(() => projectMoves(source, waiting), [source, waiting])
  const focus = moveFocus(activeId, waiting, answers)
  const refusedFrom =
    activeId === undefined
      ? undefined
      : answers
          .find(
            ({ result, request }) =>
              result === 'refused' && request.move.cardIds.includes(activeId),
          )
          ?.request.move.from?.get(activeId)
  function submit(next: Submission) {
    const moving = source.moving
    if (!moving) return
    const request = submission(next, identity())
    announce('')
    setQueue((previous) => ({
      answers: previous.answers,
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
      if (result === 'refused') refused.push(request)
      else {
        const { card, move, positions } = request
        const from = commonOrigin(move.cardIds, (id) => positions.get(id))
        const { columnId, laneId } = move.to
        const column = board.columns.find((c) => c.id === columnId)?.title
        const lane =
          laneId !== undefined && laneId !== from.laneId
            ? board.lanes?.find((l) => l.id === laneId)?.title
            : undefined
        if (column !== undefined && board.moving) {
          const destination =
            lane === undefined
              ? { column }
              : from.columnId === columnId
                ? { lane }
                : { column, lane }
          const cards = { key: card.key, count: move.cardIds.length }
          messages.push(board.moving.labels.moved(cards, destination))
        }
      }
    }
    if (refused.length) setReturned([...returned, ...refused])
    announce(messages.join(' '))
    setQueue({
      waiting,
      answers: [],
      reveal: focus,
    })
  }
  const finish = useCallback((request: Request) => {
    setReturned((previous) => previous.filter((item) => item !== request))
  }, [])
  return {
    board,
    waiting,
    moved: focus !== undefined,
    refusedFrom,
    reveal: focus ?? queue.reveal,
    submit,
    returned,
    message,
    finish,
  }
}

type Navigation = {
  cursor: Active | undefined
  limits: ReadonlyMap<string, number>
}

function navigate(state: Navigation, change: Partial<Navigation>): Navigation {
  return { ...state, ...change }
}

function sameActive(a: Active | undefined, b: Active | undefined) {
  return (
    a?.id === b?.id &&
    a?.index === b?.index &&
    a?.columnId === b?.columnId &&
    a?.laneId === b?.laneId &&
    a?.part === b?.part
  )
}

function Result({
  board: source,
  focused,
  follow,
}: {
  board: BoardProps
  focused: ReturnType<typeof focusState>
  follow: ReturnType<typeof createOpenedTracker>
}) {
  const [{ cursor, limits: savedLimits }, dispatch] = useReducer(navigate, {
    cursor: undefined,
    limits: new Map<string, number>(),
  })
  const moves = useMoves(source, cursor?.id)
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
  const limits =
    cursor?.id !== undefined &&
    (moves.moved ||
      board.pending?.has(cursor.id) === true ||
      board.opened === cursor.id)
      ? includeCard(savedLimits, locateCard(cursor.id))
      : savedLimits
  if (limits !== savedLimits) dispatch({ limits })
  const nav = navigation(board, limits)
  const opened = nav.opened(board.opened)
  const active = nav.reconcile(
    cursor && moves.refusedFrom ? { ...cursor, ...moves.refusedFrom } : cursor,
  )
  if (!sameActive(cursor, active)) dispatch({ cursor: active })
  const current = columns.findIndex((c) => c.id === active?.columnId)

  const total = itemCount(board)
  const { busy, change, select } = useSelectionRange({
    selection,
    itemCount: total,
    resultKey: board.resultKey,
    onSelectionChange: (next) => {
      session.drag.rememberSelection(next, session.anchor())
      onSelectionChange(next)
    },
  })
  const selected = selectedCount(selection, total) > 0
  const { node: scrollerNode, attach: attachScroller } =
    useObservedRef<HTMLDivElement>()
  const { width, height } = useRect(scrollerNode)
  const gap = useProbe()
  const laneProbe = useProbe()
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
    scrollerNode,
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
      ? windowRange(view.range, columns.length, 0)
      : undefined
  useLayoutEffect(() => {
    if (!range || board.lanes) return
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
  }, [
    board.lanes,
    source.onRangeChange,
    board.sourceRange,
    columns,
    session,
    range,
  ])
  function reveal(target: Active) {
    const index = columns.findIndex((column) => column.id === target.columnId)
    if (index < 0) return
    if (target.part !== 'lane') axis.scrollToIndex(index)
    const port = session.ports.get(listKey(target))
    if (target.laneId !== undefined) {
      if (target !== active || !port) session.request(target)
      else if (target.part !== 'lane') port.reveal(target.index)
      return
    }
    if (target.index < 0) return
    if (port) port.reveal(target.index)
    else session.defer({ columnId: target.columnId, index: target.index })
  }
  function move(target: Active, focus = true, nextLimits = limits) {
    session.defer()
    if (focus) focused.enter()
    dispatch({ cursor: target, limits: nextLimits })
    reveal(target)
    if (focus) focused.restore(session.focus.get(focusKey(target)))
  }
  function onReady(list: BoardList) {
    const pending = session.pending()
    if (!pending || !sameList(pending, list)) return
    const port = session.ports.get(listKey(list))
    if (!port) return
    session.defer()
    if ('index' in pending) port.reveal(pending.index)
    else move(nav.at(list, port.at(pending.height)))
  }
  function restoreCurrent() {
    if (active) focused.restore(session.focus.get(focusKey(active)))
  }
  const restoreFocus = useEffectEvent(restoreCurrent)
  const header = active?.index === -1
  const retained = view.items.some((item) => item.index === current)
  const collapsedActive = columns.at(current)?.collapsed
  useLayoutEffect(() => {
    restoreFocus()
  }, [
    active?.columnId,
    active?.laneId,
    active?.part,
    header,
    retained,
    collapsedActive,
  ])
  function enter(column: BoardColumn, header: boolean) {
    focused.enter()
    if (focused.restoring()) return
    const target =
      active?.columnId === column.id
        ? active
        : nav.at({ columnId: column.id }, 0)
    if (!header || column.collapsed || !column.count) {
      if (active?.columnId !== column.id) dispatch({ cursor: target })
      reveal(target)
    }
  }
  function clear() {
    session.setAnchor()
    change(clearSelection())
  }
  function press(list: BoardList, index: number, mode: Press) {
    const target = nav.at(list, index)
    if (target.id === undefined) return
    move(target)
    if (mode === 'extend') {
      const from = session.anchor() ?? active
      const location =
        from?.id === undefined ? undefined : locateCard(from.id, from)
      const candidate = location ? { ...location, id: from?.id } : from
      const available =
        candidate !== undefined &&
        sameList(candidate, list) &&
        candidate.index >= 0 &&
        candidate.index < nav.cell(list).size
      const loaded = available ? getCard(list, candidate.index) : undefined
      const anchor =
        available && (!loaded || loaded.id === candidate.id)
          ? candidate
          : target
      session.setAnchor(anchor)
      select(
        cardInterval(anchor, target, getCard),
        target.id,
        true,
        (start, end, signal) => board.cardIds(list, start, end, signal),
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
    dispatch({ cursor: target })
    focused.restore(session.focus.get(focusKey(target)))
  }
  function submit(next: Submission) {
    if (next.menu) focused.enter()
    moves.submit(next)
  }
  const { gesture, overlay, ...drag } = useDrag(
    session.drag,
    board,
    {
      node: scrollerNode,
      width,
      height,
      expanded: expanded.width - expanded.height,
      collapsed: collapsed.width - expanded.height,
      header: heading.height,
      inset: inset.width,
      laneHeader: laneProbe.height,
      gap: gap.height,
      axis,
      offsets,
    },
    focusCard,
    submit,
  )
  const restoreMoved = useEffectEvent((id: string) => {
    const at = board.locateCard(id, active)
    if (at && focused.inside() && active?.id === id) {
      focused.restore(session.focus.get(listKey(at)))
      reveal(active)
    }
  })
  const blocked = !range || !opened || drag.dragging !== undefined
  const followOpened = useEffectEvent(() => {
    if (!opened || active?.id === board.opened) return
    session.setAnchor()
    move(opened, false)
  })
  useLayoutEffect(() => {
    if (follow(board.opened, blocked)) followOpened()
  }, [follow, board.opened, blocked])
  useLayoutEffect(() => {
    if (moves.reveal) restoreMoved(moves.reveal.id)
  }, [moves.reveal])
  useLayoutEffect(() => {
    for (const item of waiting)
      item.remember(session.drag.position(item.card.id, board))
  }, [waiting, session, board])
  function returning(item: Request) {
    function locate(start: boolean) {
      return start
        ? item.position()
        : session.drag.position(
            item.card.id,
            board,
            item.move.from?.get(item.card.id)?.columnId,
          )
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
          ? getCard(listOf(active), active.index)
          : undefined,
        active?.columnId,
      )
    ) {
      event.preventDefault()
      return
    }
    const column = columns.at(current)
    if (!active || !column || event.altKey) return
    const ctrl = event.ctrlKey || event.metaKey
    switch (event.key) {
      case 'Escape':
        event.preventDefault()
        clear()
        return
      case 'a':
      case 'A':
        if (!ctrl || event.shiftKey || total === 0) return
        event.preventDefault()
        change(selectAll())
        return
      case 'Enter':
      case ' ':
        if (active.index < 0) return
        event.preventDefault()
        press(
          listOf(active),
          active.index,
          event.key === ' ' ? 'toggle' : 'open',
        )
        return
    }
    const step = nav.step(active, event.key, ctrl, event.shiftKey)
    if (!step) return
    event.preventDefault()
    if ('toggle' in step) {
      board.onLaneToggle?.(step.toggle)
      return
    }
    const port = session.ports.get(listKey(active))
    if ('across' in step) {
      session.setAnchor()
      const dest = step.across
      const midpoint = port?.midpoint(active.index) ?? 0
      const mounted = session.ports.get(listKey(dest))
      if (mounted) move(nav.at(dest, mounted.at(midpoint)))
      else {
        session.defer({ ...dest, height: midpoint })
        axis.scrollToIndex(columns.findIndex((c) => c.id === dest.columnId))
      }
      return
    }
    const target =
      'page' in step
        ? nav.at(active, port?.page(active.index, step.page) ?? active.index)
        : step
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
  function showMore(list: BoardList) {
    const { size } = nav.cell(list)
    move(
      { ...list, index: size, id: getCard(list, size)?.id },
      true,
      new Map(limits).set(listKey(list), size + nextBatch),
    )
  }
  function enterLane(target: Active) {
    focused.enter()
    if (!focused.restoring()) move(target)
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
        opened={opened?.columnId === column.id}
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
      laneRef={board.lanes ? laneProbe.attach : undefined}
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
      ref={attachScroller}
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
      {range &&
        (board.lanes ? (
          <Lanes
            board={board}
            lanes={board.lanes}
            toggle={board.onLaneToggle}
            session={session}
            drag={drag}
            sourceReport={source.onRangeChange}
            active={active}
            opened={opened}
            items={view.items}
            limits={limits}
            selected={selected}
            busy={busy}
            element={scrollerNode}
            height={height}
            header={heading.height}
            laneHeader={laneProbe.height}
            inset={inset.width}
            gap={expanded.height}
            width={expanded.width - expanded.height}
            estimate={estimate.height}
            padding={bulk.height}
            revision={revision}
            press={press}
            onReady={onReady}
            showMore={showMore}
            enter={enterLane}
            restore={restoreCurrent}
            leave={focused.leave}
          />
        ) : (
          view.items.map(renderColumn)
        ))}
    </BoardFrame>
  )
}

export function Board(props: BoardProps) {
  const [focused] = useState(focusState)
  const [follow] = useState(createOpenedTracker)
  return (
    <Result
      key={props.resultKey}
      board={props}
      focused={focused}
      follow={follow}
    />
  )
}
