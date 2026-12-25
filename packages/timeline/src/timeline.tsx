import {
  createOpenedTracker,
  historyKey,
  sameIndices,
  selectedCount,
  useObservedRef,
  useRect,
} from '@aster/grid'
import {
  AgentAvatar,
  Avatar,
  BulkBar,
  BulkSpace,
  Button,
  SplitPane,
  SplitPaneMenu,
  TimelineFrame,
  TimelineGridColumn,
  TimelineLaneSidebar,
  TimelineLowerTick,
  TimelineNonWorkingColumn,
  TimelinePane,
  useGridFocus,
  useTimelineCard,
  useTimelineFocus,
  type SplitPaneMode,
  type TimelineItemCardPayload,
  type TimelineLaneDisclosure,
} from '@aster/ui'
import {
  useEffect,
  useEffectEvent,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react'
import {
  clipBarsForLayout,
  computeBarGeometry,
  shownBar,
  type LayoutBar,
} from './bar-layout'
import {
  RowSurface,
  barCellRect,
  barDomId,
  noteDomId,
  positionRow,
  tickRect,
  todayPositionRef,
  triggerDomId,
  useRowEvent,
} from './bar-parts'
import { BottomStrip } from './bottom-strip'
import { useDayView } from './day-view'
import { DependencyLayer } from './dependency-layer'
import { EmbeddedTable } from './embedded-table'
import type { PressEmpty } from './empty-row'
import { setTimelineHeight, setTimelineWidth } from './geometry'
import { ItemRow, detailFor } from './item-row'
import { LaneHeader, LaneRow } from './lane-row'
import { LinkLabel, useLinkSession } from './link-session'
import type { LinkBar } from './linking'
import {
  barMidpoint,
  navigateTimeline,
  resolveBoundPendingMove,
  type BoundPendingMove,
} from './navigation'
import { barSubLaneY, itemBarY, laneRowHeight, packIntervals } from './packing'
import { createRevealTracker } from './reveal'
import { getRowBarsState } from './row-bars'
import { hitRegion } from './scale'
import { useScheduleEditing } from './schedule-editing'
import { createScheduleSession } from './schedule-session'
import type {
  TimelineBar,
  TimelineLaneRow,
  TimelineMode,
  TimelineProps,
} from './types'
import { UpperTicks } from './upper-ticks'
import { noRows, useChart } from './use-chart'

function timelineWidthRef(width: number) {
  return (element: HTMLElement | null) => {
    if (element) setTimelineWidth(element, width)
  }
}

function timelineHeightRef(height: number) {
  return (element: HTMLElement | null) => {
    if (element) setTimelineHeight(element, height)
  }
}

function resolveSplitMode(mode: TimelineMode): SplitPaneMode {
  if (mode === 'table') return 'leading'
  if (mode === 'timeline') return 'trailing'
  return 'split'
}

function buildActiveDescription(
  activeLaneRow: TimelineLaneRow | undefined,
  activeBar: TimelineBar | undefined,
): string | undefined {
  const parts: string[] = []
  if (activeLaneRow !== undefined) {
    parts.push(activeLaneRow.header.name)
    if (activeLaneRow.header.statsSummary.length > 0)
      parts.push(activeLaneRow.header.statsSummary)
  }
  if (activeBar !== undefined && activeBar.accessibleDescription.length > 0)
    parts.push(activeBar.accessibleDescription)
  return parts.length > 0 ? parts.join(' ') : undefined
}

function buildLaneDisclosure(
  laneRow: TimelineLaneRow | undefined,
  buttonLabel: string,
  closeLabel: string,
): TimelineLaneDisclosure | undefined {
  if (laneRow === undefined) return undefined
  return {
    buttonLabel,
    name: laneRow.header.name,
    statsSummary: laneRow.header.statsSummary,
    closeLabel,
  }
}

function renderCardOwnerAvatar(payload: TimelineItemCardPayload) {
  if (payload.ownerId === undefined) return null
  return payload.ownerAgent ? (
    <AgentAvatar name={payload.ownerName} size="xs" decorative />
  ) : (
    <Avatar
      memberId={payload.ownerId}
      name={payload.ownerName}
      src={payload.ownerSrc}
      size="xs"
      decorative
    />
  )
}

export function Timeline<Row = never>(props: TimelineProps<Row>) {
  const {
    label,
    mode,
    rangeStart,
    rangeEnd,
    rowCount,
    resultKey,
    layoutRevision,
    formatUpperTick,
    formatLowerTick,
    formatCount,
    formatClusterTitle,
    todayLabel,
    emptyText,
    split,
    toolbar,
    rowKind,
    scheduling,
    calendar,
    onOpen: openItem,
    barColor,
  } = props
  const proposal = scheduling?.proposal
  const prefix = useId()
  const activeDescId = noteDomId(prefix)
  const table = props.rowKind === 'item' ? props.grid : undefined
  const bulkBar = table?.bulkBar
  const { node: bulkSpace, attach: attachBulkSpace } =
    useObservedRef<HTMLDivElement>()
  const bulkHeight = useRect(bulkSpace).height
  const chart = useChart(props, bulkBar && bulkHeight)
  const {
    proposed,
    showsDays,
    rangeKey,
    measures,
    cursor,
    rows,
    days,
    mountedRows,
    gridRows,
    activeSource,
    activeBar,
    collapsed,
    setCollapsed,
    tableLayout,
    pane: { min, max, width },
  } = chart
  const { probes } = measures
  const pane = useTimelineFocus()
  const tableFocus = useGridFocus()
  const card = useTimelineCard()
  const gridStrip = useObservedRef<HTMLDivElement>()
  const separatorRef = useRef<HTMLDivElement>(null)
  const [splitMenuOpen, setSplitMenuOpen] = useState(false)
  const bulkOpen = !!(
    table &&
    bulkBar &&
    selectedCount(table.selection, table.itemCount)
  )
  const opened = props.rowKind === 'item' ? props.opened : undefined
  const chartOnly = mode === 'timeline' || (mode === 'split' && collapsed)
  // Only items have a table beside the chart.
  const focusNode =
    chartOnly || props.rowKind !== 'item' ? pane.node : tableFocus.node
  useImperativeHandle<HTMLElement | null, HTMLElement | null>(
    props.focusRef,
    () => focusNode,
    [focusNode],
  )
  const [session] = useState(createScheduleSession)
  function hasRow(row: number) {
    return row >= 0 && row < rowCount
  }
  // Where a bar stands in its row.
  function heightsOf(row: number, barId: string) {
    const { rowHeight, barHeight, lane } = measures
    if (barHeight <= 0 || rowHeight <= 0) return null
    function from(y: number) {
      return { start: y, end: y + barHeight }
    }
    if (props.rowKind === 'item') return from(itemBarY(rowHeight, barHeight))
    const mounted = mountedRows.get(row)
    const entry =
      mounted?.kind === 'lane'
        ? mounted.positioned.find(({ bar }) => bar.id === barId)
        : undefined
    if (entry) return from(barSubLaneY(entry.lane, lane))
    const source = props.getRow(row)
    if (!source) return null
    const found = packIntervals(
      clipBarsForLayout(source.bars, rangeStart, rangeEnd),
    ).items.find(({ item }) => item.bar.id === barId)
    return found ? from(barSubLaneY(found.lane, lane)) : null
  }
  function revealRow(row: number) {
    if (hasRow(row)) rows.axis.scrollToIndex(row, 'auto')
  }
  function revealHeights(row: number, barId: string) {
    if (!hasRow(row)) return
    const heights = heightsOf(row, barId)
    if (heights) rows.axis.revealItemSubRange(row, heights.start, heights.end)
    else revealRow(row)
  }
  function revealBar(row: number, bar: TimelineBar) {
    revealHeights(row, bar.id)
    if (days.viewportWidth <= 0) return
    const paint = computeBarGeometry(
      shownBar(bar, proposed, session.read().drag?.draft),
      rangeStart,
      rangeEnd,
      days.dayWidth,
    )
    if (paint === null) return
    const hit = hitRegion(paint, Math.max(days.canvasWidth, 1))
    days.axis.axis.revealRange(
      Math.min(paint.x, hit.x),
      Math.max(paint.x + paint.width, hit.x + hit.width),
    )
  }
  function revealActive() {
    if (activeBar) revealBar(cursor.row, activeBar)
    else revealRow(cursor.row)
  }
  function selectBar(row: number, bar: LayoutBar, reveal = false) {
    cursor.go(row, bar.id, barMidpoint(bar))
    if (reveal) revealBar(row, bar.bar)
  }
  function selectRow(row: number) {
    cursor.go(row)
  }
  // Goes where the keys lead.
  function goTo(row: number, barId: string | undefined) {
    const there = getRowBarsState(props, row, proposed)
    const bar =
      there.status === 'bars'
        ? there.bars.find(({ id }) => id === barId)
        : undefined
    if (bar) {
      selectBar(row, bar, true)
      return
    }
    cursor.go(row, barId)
    rows.axis.scrollToIndex(row, 'auto')
  }
  // The row has to load before anybody can go to it.
  function waitFor(move: BoundPendingMove['move'], targetBarId?: string) {
    cursor.wait({
      resultKey,
      rangeKey,
      sourceRow: cursor.row,
      sourceBarId: activeBar?.id,
      targetBarId,
      move,
    })
    rows.axis.scrollToIndex(move.targetRow, 'auto')
  }
  const editing = useScheduleEditing({
    chart: props,
    session,
    days,
    source: activeSource,
    bar: activeBar,
    shown: showsDays,
    card,
    pane,
    onRow: (row, reveal) => {
      selectRow(row)
      if (reveal) rows.axis.scrollToIndex(row, 'auto')
    },
    onBar: (row, bar) => {
      selectBar(row, bar, true)
    },
    onReveal: revealActive,
  })
  const links =
    showsDays && !proposal && !editing.picking ? scheduling?.links : undefined
  const linkLayout = {
    items: rows.view.items,
    canvasWidth: days.canvasWidth,
    rangeStart,
    rangeEnd,
    dayWidth: days.dayWidth,
    barHeight: measures.barHeight,
    diamondSize: measures.diamondSize,
    handleOffset: measures.handleSize.width,
  }
  const linking = useLinkSession({
    links,
    viewport: measures.scroll.node,
    bounds: {
      left: measures.width - days.viewportWidth,
      top: measures.headerHeight,
      width: days.viewportWidth,
      height: measures.visibleHeight,
    },
    horizontal: days.axis,
    vertical: rows,
    layout: linkLayout,
    resultKey,
    getRow: props.getRow,
    byBar: chart.index?.byBar,
    schedule: session,
    activate({ bar, row }: LinkBar) {
      const [clipped] = clipBarsForLayout([bar], rangeStart, rangeEnd)
      if (clipped) selectBar(row, clipped)
      card.dismissHover()
      card.closeWithoutRestore()
      pane.focus(false)
    },
  })
  function pressEmpty(...press: Parameters<PressEmpty>) {
    if (!linking.session.read()) editing.pressEmpty(...press)
  }
  function renderLinks(hover: string | undefined, focused: boolean) {
    const { index, start, end } = chart
    const { measurements, measuredIndices, items } = rows.view
    const top = items.find((item) => item.index === start)?.start
    const bottom = items.find((item) => item.index === end - 1)?.end
    if (
      !index ||
      !measurements ||
      !sameIndices(measuredIndices, chart.linkedRows) ||
      top === undefined ||
      bottom === undefined ||
      !measures.diamondSize ||
      !measures.barHeight
    )
      return null
    return (
      <DependencyLayer
        linkSession={linking.session}
        linkLayout={linkLayout}
        proposed={proposed}
        session={scheduling ? session : undefined}
        dependencyIndex={index}
        windowStart={start}
        windowEnd={end}
        highlight={
          hover ?? (focused && !cursor.pending ? activeBar?.id : undefined)
        }
        positions={measurements}
        origin={top}
        height={bottom - top}
        rangeStart={rangeStart}
        rangeEnd={rangeEnd}
        dayWidth={days.dayWidth}
        barHeight={measures.barHeight}
        diamondSize={measures.diamondSize}
        canvasWidth={days.canvasWidth}
      />
    )
  }

  // Another density or font size moves everything.
  const revealAgain = useEffectEvent(revealActive)
  useLayoutEffect(() => {
    if (measures.ready) revealAgain()
  }, [
    measures.ready,
    measures.rowHeight,
    measures.barHeight,
    measures.lane.minHeight,
  ])

  // The embedded grid waits for its editor before moving the shared row.
  const [followOpened] = useState(createOpenedTracker)
  const blocked =
    measures.visibleHeight <= 0 ||
    rows.view.count !== rowCount ||
    editing.picking
  const follow = useEffectEvent(() => {
    if (!chartOnly) return
    if (
      !followOpened(opened?.id, blocked) ||
      !opened ||
      opened.index === cursor.row
    )
      return
    selectRow(opened.index)
    rows.axis.scrollToIndex(opened.index, 'auto')
  })
  useLayoutEffect(() => {
    follow()
  }, [chartOnly, opened?.id, blocked])

  // Reveal active bar on target change or once a newly shown timeline viewport finishes measuring.
  const [revealTracker] = useState(createRevealTracker)
  const revealReady = days.viewportWidth > 0 && measures.ready
  // Loading a bar into an item row is not a navigation.
  function revealKey(row: number, barId = '') {
    return rowKind === 'item'
      ? row
      : resultKey + '|' + String(row) + '|' + barId
  }
  function revealTarget() {
    const { row } = cursor
    return {
      key: revealKey(row, activeBar?.id),
      row,
      loaded: row >= 0 && (rowKind === 'item' || activeSource !== undefined),
    }
  }
  const syncReveal = useEffectEvent(() => {
    revealTracker.sync(showsDays, revealReady, revealTarget(), rowCount, () => {
      if (!linking.session.read() && activeBar) revealBar(cursor.row, activeBar)
    })
  })
  const activeBarIdKey = activeBar?.id
  useEffect(() => {
    syncReveal()
  }, [
    showsDays,
    days.viewportWidth,
    measures.ready,
    resultKey,
    cursor.row,
    activeBarIdKey,
    mode,
    collapsed,
  ])

  // The row that a move waits for can be here now.
  const resolvePending = useEffectEvent(() => {
    if (!cursor.pending) return
    const resolution = resolveBoundPendingMove(
      cursor.pending,
      resultKey,
      rangeKey,
      rowCount,
      (row) => getRowBarsState(props, row, proposed),
    )
    switch (resolution.kind) {
      case 'cancel':
        cursor.wait(undefined)
        return
      case 'restore':
        cursor.go(resolution.row, resolution.barId)
        revealRow(resolution.row)
        return
      case 'pending': {
        const { targetRow } = resolution.pending.move
        if (targetRow === cursor.pending.move.targetRow) return
        cursor.wait(resolution.pending)
        rows.axis.scrollToIndex(targetRow, 'auto')
        return
      }
      case 'focus':
        goTo(resolution.row, resolution.barId)
    }
  })
  useEffect(() => {
    if (cursor.pending) resolvePending()
  }, [
    cursor.pending,
    resultKey,
    layoutRevision,
    rowCount,
    props.getRow,
    rangeKey,
  ])
  const dayView = useDayView({
    chart: props,
    rangeKey,
    days,
    tracker: revealTracker,
    target: revealTarget,
  })
  function followLink(
    { row, barId }: { row: number; barId: string },
    focusVisible: boolean,
  ) {
    card.closeWithoutRestore()
    pane.focus(focusVisible)
    const there = getRowBarsState(props, row, proposed)
    if (there.status === 'bars') {
      // It can lie outside the days of the chart.
      const bar = there.bars.find(({ id }) => id === barId)
      if (bar) selectBar(row, bar, true)
    } else if (there.status === 'unloaded')
      waitFor(
        {
          targetRow: row,
          direction: row > cursor.row ? 1 : -1,
          targetMid: 0,
        },
        barId,
      )
  }
  function handleTimelineFocus() {
    if (session.read().drag || linking.session.read() || cursor.pending) return
    revealActive()
  }
  function openRow(id: string) {
    card.closeWithoutRestore()
    openItem?.(id)
  }
  function showDetails() {
    if (!activeBar) return
    revealBar(cursor.row, activeBar)
    card.open(
      triggerDomId(prefix, cursor.row, activeBar.id),
      detailFor(
        cursor.row,
        activeBar,
        scheduling,
        resultKey,
        editing.pick,
        editing.submit,
      ),
    )
  }
  // Back to where the move began, as far as that is still there.
  function giveUpMove({ sourceRow, sourceBarId }: BoundPendingMove) {
    const row = Math.min(rowCount - 1, Math.max(-1, sourceRow))
    cursor.go(row, row === sourceRow ? sourceBarId : undefined)
    revealRow(row)
  }
  function onTimelineKey(event: KeyboardEvent<HTMLElement>) {
    if (event.target !== event.currentTarget) return
    if (linking.session.read()) {
      if (event.key === 'Escape') {
        event.preventDefault()
        linking.cancel()
      }
      return
    }
    if (session.read().drag) {
      if (event.key === 'Escape') {
        event.preventDefault()
        session.send({ type: 'cancel' })
      }
      return
    }
    if (event.key === 'Escape' && proposal && proposal.status !== 'applying') {
      event.preventDefault()
      scheduling.onCancel()
      return
    }
    const step = historyKey(event)
    const grid = props.rowKind === 'item' ? props.grid : undefined
    if (step && grid?.onCommit) {
      event.preventDefault()
      if (step === 'undo') grid.onUndo()
      else grid.onRedo()
      return
    }
    if (event.key === 'F2' && editing.editableId !== undefined) {
      event.preventDefault()
      if (activeBar) editing.pick(cursor.row, activeBar, true)
      else editing.pickEmpty(cursor.row, editing.editableId, undefined)
      return
    }
    const { range } = rows.view
    const action = navigateTimeline(
      event,
      cursor.row,
      activeBar?.id,
      rowCount,
      range === null ? 0 : range.endIndex - range.startIndex + 1,
      (row) => getRowBarsState(props, row, proposed),
    )
    if (action === undefined) return
    event.preventDefault()
    if (action === 'close') {
      if (cursor.pending) giveUpMove(cursor.pending)
      card.close()
    } else if (action === 'open' && openItem) {
      if (activeBar) revealBar(cursor.row, activeBar)
      const id =
        rowKind === 'lane'
          ? activeBar?.id
          : hasRow(cursor.row)
            ? props.getRow(cursor.row)?.id
            : undefined
      if (id !== undefined) openRow(id)
    } else if (action === 'open' || action === 'details') showDetails()
    else if (action.kind === 'pending') waitFor(action)
    else goTo(action.row, action.barId)
  }
  const activeId = activeBar?.id ?? editing.emptyId
  const activeBarId =
    !cursor.pending && cursor.row >= 0 && activeId !== undefined
      ? barDomId(prefix, cursor.row, activeId)
      : undefined
  const activeLaneRow = activeSource?.kind === 'lane' ? activeSource : undefined
  const activeDescription = buildActiveDescription(activeLaneRow, activeBar)

  function selectCluster(row: number, member: LayoutBar) {
    selectBar(row, member)
    revealHeights(row, member.bar.id)
    revealTracker.mark(revealReady, revealKey(row, member.bar.id))
    if (days.viewportWidth <= 0) return
    const paint = computeBarGeometry(
      member.bar,
      rangeStart,
      rangeEnd,
      days.dayWidth,
    )
    if (paint !== null) dayView.center(paint)
  }
  const onSelect = useRowEvent(selectBar)
  const onOpenRow = useRowEvent(openRow)
  const onSelectCluster = useRowEvent(selectCluster)
  const onPicker = useRowEvent(editing.pick)
  const onSubmit = useRowEvent(editing.submit)
  const onMove = useRowEvent(editing.movePointer)
  const onPressEmpty = useRowEvent(pressEmpty)
  const onPickEmpty = useRowEvent(editing.pickEmpty)
  const onScrollDraft = useRowEvent(editing.scrollDraft)
  const mountedItems = measures.ready
    ? rows.view.items.filter((item) => item.index < rowCount)
    : noRows
  function renderLaneHeaders() {
    if (props.rowKind !== 'lane') return null
    const { laneStatSeparator } = props
    return mountedItems.map(({ index, start }) => {
      const row = mountedRows.get(index)
      const layout = row?.kind === 'lane' ? row : undefined
      return (
        <LaneHeader
          key={index}
          index={index}
          start={start}
          layout={layout}
          active={index === cursor.row}
          height={layout?.height ?? laneRowHeight(1, measures.lane)}
          laneStatSeparator={laneStatSeparator}
        />
      )
    })
  }
  function renderTimelineRows() {
    return mountedItems.map(({ index, start }) => {
      const row = mountedRows.get(index)
      const active = index === cursor.row
      const activeId = active ? activeBar?.id : undefined
      const describedById =
        active && activeDescription !== undefined ? activeDescId : undefined
      const layout = row?.kind === 'lane' ? row : undefined
      const height = layout?.height ?? laneRowHeight(1, measures.lane)
      if (rowKind === 'item' && mode === 'split' && !collapsed) {
        const gridRow = gridRows.get(index)
        const source = row?.kind === 'lane' ? row.row : row
        const sameKind = gridRow?.kind === source?.kind
        const sameId = gridRow?.id === source?.id
        if (!sameKind || !sameId) throw Error('TIMELINE_GRID_MISMATCH')
      }
      const current = row?.kind === 'item' && row.id === opened?.id
      const size = row?.kind ?? rowKind
      const common = {
        prefix,
        size,
        index,
        start,
        active,
        activeId,
        describedById,
        visibleSpan: days.visibleSpan,
        formatCount,
        selectBar: onSelect,
        openItem: openItem && onOpenRow,
        barColor,
      }
      return {
        marker:
          chartOnly && current ? positionRow(start, undefined) : undefined,
        surface: (
          <RowSurface
            key={index}
            opened={current}
            index={index}
            start={start}
            active={active}
            size={size}
            height={rowKind === 'lane' ? height : undefined}
          />
        ),
        cells:
          rowKind === 'lane' ? (
            <LaneRow
              key={index}
              {...common}
              layout={layout}
              height={height}
              laneMetrics={measures.lane}
              measureElement={rows.axis.measureElement}
              formatClusterTitle={formatClusterTitle}
              selectCluster={onSelectCluster}
            />
          ) : (
            <ItemRow
              key={index}
              opened={current}
              {...common}
              row={row?.kind === 'lane' ? undefined : row}
              measureElement={
                mode === 'timeline' || collapsed
                  ? rows.axis.measureElement
                  : undefined
              }
              rangeStart={rangeStart}
              rangeEnd={rangeEnd}
              dayWidth={days.dayWidth}
              rowHeight={measures.rowHeight}
              barHeight={measures.barHeight}
              canvasWidth={days.canvasWidth}
              diamondSize={measures.diamondSize}
              rangeKey={rangeKey}
              resultKey={resultKey}
              session={session}
              scheduling={scheduling}
              picker={editing.picking}
              picked={active ? editing.pickedDay : undefined}
              pressEmpty={onPressEmpty}
              pickEmpty={onPickEmpty}
              calendar={calendar}
              proposed={proposed}
              viewport={measures.viewport.node}
              horizontalViewportWidth={days.viewportWidth}
              offsets={days.axis.offsets}
              anchorRef={editing.anchor.attach}
              linkSession={linking.session}
              press={linking.press}
              linkHandle={linking.handle}
              startPicker={onPicker}
              submit={onSubmit}
              movePointer={onMove}
              scrollDraft={onScrollDraft}
            />
          ),
      }
    })
  }
  function renderLeading() {
    if (props.rowKind === 'item') {
      const { grid } = props
      if (!grid) return null
      return (
        <EmbeddedTable
          grid={grid}
          chart={props}
          getRow={
            mode === 'table'
              ? grid.getRow
              : (index) =>
                  gridRows.has(index) ? gridRows.get(index) : grid.getRow(index)
          }
          embedded={{
            tableFocus,
            bulkOpen,
            followOpened,
            editingSchedule: editing.picking,
            sharedVertical: chart.sharedVertical,
            activeRow: cursor.row,
            onActiveRowChange: selectRow,
            horizontalStrip: gridStrip.node,
            onHorizontalLayout: chart.setTableLayout,
            twoTierHeader: showsDays,
          }}
        />
      )
    }
    return (
      <TimelineLaneSidebar
        headerLabel={props.laneHeaderLabel}
        activeLaneDisclosure={buildLaneDisclosure(
          activeLaneRow,
          props.laneDetailsLabel,
          props.laneDetailsCloseLabel,
        )}
        canvasRef={timelineHeightRef(rows.view.totalSize)}
      >
        {renderLaneHeaders()}
      </TimelineLaneSidebar>
    )
  }
  function renderTrailing() {
    if (!showsDays) return null
    const drawn = renderTimelineRows()
    return (
      <TimelinePane
        linkLabel={
          links ? (
            <LinkLabel
              links={links}
              session={linking.session}
              horizontal={days.axis.offsets}
              vertical={rows.offsets}
              width={days.viewportWidth}
              height={measures.visibleHeight}
              position={barCellRect}
            />
          ) : undefined
        }
        rowSurfaces={drawn.map((row) => row.surface)}
        openedRef={drawn.find((row) => row.marker)?.marker}
        viewportRef={measures.viewport.attach}
        viewportNode={measures.viewport.node}
        panStrip={days.strip.node}
        upperTrackRef={timelineWidthRef(days.canvasWidth)}
        lowerTrackRef={timelineWidthRef(days.canvasWidth)}
        bgTrackRef={timelineWidthRef(days.canvasWidth)}
        bodyHeightRef={timelineHeightRef(rows.view.totalSize)}
        bodyTrackRef={timelineWidthRef(days.canvasWidth)}
        paneRef={pane.attach}
        todayRef={todayPositionRef(days.todayX ?? 0)}
        label={label}
        rowCount={rowCount}
        colCount={rowKind === 'item' ? 1 : -1}
        activeBarId={activeBarId}
        activeDescId={activeDescId}
        activeBarDescription={activeDescription}
        onKey={onTimelineKey}
        onFocus={handleTimelineFocus}
        upperTicks={
          days.visibleSpan && (
            <UpperTicks
              offsets={days.axis.offsets}
              width={days.viewportWidth}
              ticks={days.upperTicks}
              format={formatUpperTick}
            />
          )
        }
        lowerTicks={days.visibleLower.map((tick) => (
          <TimelineLowerTick
            key={tick.key}
            ref={tickRect(tick.x, tick.width)}
            label={formatLowerTick(tick)}
            today={tick.isToday}
            nonWorking={tick.isNonWorking}
            divider={tick.width > 1}
          />
        ))}
        nonWorkingMarks={
          <>
            {days.visibleLower.map((tick) => (
              <TimelineGridColumn
                key={tick.key}
                ref={tickRect(tick.x, tick.width)}
              />
            ))}
            {days.visibleNonWorking.map((span) => (
              <TimelineNonWorkingColumn
                key={span.key}
                ref={tickRect(span.x, span.width)}
              />
            ))}
          </>
        }
        renderLinks={chart.index ? renderLinks : undefined}
        showTodayLine={days.todayX !== null}
      >
        {drawn.map((row) => row.cells)}
        {editing.renderPicker()}
      </TimelinePane>
    )
  }
  function clearRows() {
    table?.onSelectionChange({ mode: 'some', ids: new Set() })
  }
  return (
    <TimelineFrame
      bulkProbe={bulkBar ? <BulkSpace ref={attachBulkSpace} /> : undefined}
      scheduling={scheduling}
      scrollRef={measures.scroll.attach}
      headerProbeRef={probes.header}
      tableHeaderProbeRef={probes.tableHeader}
      rowProbeRef={probes.row}
      groupProbeRef={probes.group}
      onFollowLink={followLink}
      fill={props.fill}
      handleProbeRef={probes.handle}
      diamondProbeRef={probes.diamond}
      barProbeRef={probes.bar}
      gapProbeRef={probes.gap}
      padProbeRef={probes.pad}
      paneMinProbeRef={probes.paneMin}
      dividerProbeRef={probes.divider}
      laneHeaderProbeRef={probes.laneHeader}
      laneSampleText={props.rowKind === 'lane' ? props.laneHeaderLabel : label}
      pane={pane}
      card={card}
      todayAction={
        showsDays ? (
          <>
            {mode === 'split' && (
              <SplitPaneMenu
                width={width}
                min={min}
                max={max}
                defaultWidth={split.defaultWidth}
                collapsed={collapsed}
                onWidthChange={split.onWidthChange}
                onCollapsedChange={setCollapsed}
                menuLabel={split.menuLabel}
                narrowLabel={split.narrowLabel}
                widenLabel={split.widenLabel}
                resetLabel={split.resetLabel}
                collapseLabel={split.collapseLabel}
                restoreLabel={split.restoreLabel}
                open={splitMenuOpen}
                onOpenChange={setSplitMenuOpen}
              />
            )}
            <Button
              variant="outline"
              size="sm"
              icon="Calendar"
              disabled={days.todayX === null && props.onShowToday === undefined}
              onClick={dayView.showToday}
            >
              {todayLabel}
            </Button>
          </>
        ) : undefined
      }
      renderCardOwner={renderCardOwnerAvatar}
      toolbar={toolbar}
      tabPanelValue={props.tabPanelValue}
      emptyText={rowCount === 0 ? emptyText : undefined}
      bottomStrip={
        <BottomStrip
          mode={mode}
          width={measures.width}
          paneWidth={collapsed ? 0 : width}
          canvasWidth={days.canvasWidth}
          hasTable={rowKind === 'item'}
          tableLayout={tableLayout}
          tableRef={gridStrip.attach}
          chartRef={days.strip.attach}
        />
      }
    >
      <SplitPane
        bulkBar={
          bulkBar ? (
            <BulkBar
              bar={bulkBar}
              open={bulkOpen}
              onClear={clearRows}
              onReturn={chartOnly ? pane.focus : tableFocus.focus}
            />
          ) : undefined
        }
        mode={resolveSplitMode(mode)}
        width={width}
        min={min}
        max={max}
        collapsed={collapsed}
        onWidthChange={split.onWidthChange}
        onCollapsedChange={setCollapsed}
        resizeLabel={split.resizeLabel}
        separatorRef={separatorRef}
        leading={renderLeading()}
        trailing={renderTrailing()}
      />
    </TimelineFrame>
  )
}
