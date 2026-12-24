import {
  Grid,
  createOpenedTracker,
  selectedCount,
  historyKey,
  overscan,
  useObservedRef,
  useRect,
  useMountedRows,
  sameIndices,
  useWindow,
  windowRange,
  type WindowItem,
  type GridEmbeddedConfig,
  type GridHorizontalLayout,
  type GridSharedVertical,
} from '@aster/grid'
import {
  BulkSpace,
  BulkBar,
  useGridFocus,
  AgentAvatar,
  Avatar,
  Button,
  SplitPane,
  SplitPaneMenu,
  TimelineFrame,
  TimelineLinks,
  TimelineGridColumn,
  TimelineHorizontalStrip,
  TimelineLaneSidebar,
  TimelineLowerTick,
  TimelineNonWorkingColumn,
  TimelinePane,
  TimelineStripDivider,
  TimelineStripGroup,
  TimelineStripRow,
  TimelineStripSpacer,
  dateFromDayNumber,
  dayNumber,
  formatCalendarDate,
  useDensity,
  usePrefersReducedMotion,
  useTimelineCard,
  useTimelineFocus,
  type CalendarDate,
  type SplitPaneMode,
  type TimelineItemCardPayload,
  type TimelineLaneDisclosure,
} from '@aster/ui'
import {
  memo,
  useCallback,
  useEffect,
  useEffectEvent,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
} from 'react'
import {
  setLaneY,
  setTimelineHeight,
  setTimelineWidth,
  setTimelineX,
} from './geometry'
import {
  barMidpoint,
  findNearestBar,
  horizontalOverscan,
  navigateTimeline,
  resolveBoundPendingMove,
  sortBarsByTime,
  type BoundPendingMove,
  type RowBarsState,
} from './navigation'
import {
  barSubLaneY,
  itemBarY,
  laneRowHeight,
  packIntervals,
  type MeasuredLaneMetrics,
} from './packing'
import {
  generateTicks,
  stretchedDayWidth,
  hitRegion,
  nonWorkingSpans,
  todayLineX,
  totalTimelineWidth,
} from './scale'
import { createRevealTracker } from './reveal'
import { createViewpoint } from './viewpoint'
import {
  indexDependencies,
  selectDependencies,
  drawDependency,
} from './routing'
import type {
  TimelineBar,
  TimelineLinkChange,
  TimelineRow,
  TimelineDependency,
  TimelineEndpoint,
  TimelineLaneRow,
  TimelineMode,
  TimelineProps,
} from './types'

import { displayedDates, proposalDates } from './schedule'
import {
  createScheduleSession,
  useScheduleSnapshot,
  type ScheduleSession,
} from './schedule-session'
import type { LinkBar } from './linking'

import { useLinkSession, LinkLabel, type LinkSession } from './link-session'
import { draftLine, type LinkLayout } from './link-layout'
import type { PickEmpty, PressEmpty } from './empty-row'
import { SchedulePicker } from './schedule-picker'
import {
  barDomId,
  triggerDomId,
  barCellRect,
  tickRect,
  barWidthRef,
  todayPositionRef,
  RowSurface,
  positionRow,
  useRowEvent,
} from './bar-parts'
import {
  layoutLane,
  clipBarsForLayout,
  computeBarGeometry,
  shownBar,
  type LayoutBar,
  type Preview,
} from './bar-layout'
import { UpperTicks } from './upper-ticks'
import { LaneHeader, LaneRow } from './lane-row'
import { ItemRow, detailFor } from './item-row'

const noRows: readonly WindowItem[] = []
function noGridRow() {
  return undefined
}

function shownEndpoint(
  endpoint: TimelineEndpoint,
  { proposed, draft }: Preview,
) {
  if (endpoint.row === undefined) return endpoint
  const dates = displayedDates(endpoint.barId, endpoint, proposed, draft)
  return dates === endpoint
    ? endpoint
    : { ...endpoint, start: dates.start, end: dates.end }
}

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

function buildEmbeddedGridConfig(
  sharedVertical: GridSharedVertical,
  activeRow: number,
  onActiveRowChange: (row: number) => void,
  horizontalStrip: HTMLDivElement | null,
  onHorizontalLayout: (layout: GridHorizontalLayout) => void,
  twoTierHeader: boolean,
  tableFocus: ReturnType<typeof useGridFocus>,
  bulkOpen: boolean,
  followOpened: ReturnType<typeof createOpenedTracker>,
  editingSchedule: boolean,
): GridEmbeddedConfig {
  return {
    tableFocus,
    bulkOpen,
    followOpened,
    editingSchedule,
    sharedVertical,
    activeRow,
    onActiveRowChange,
    horizontalStrip,
    onHorizontalLayout,
    twoTierHeader,
  }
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

function getRowBarsState<Row>(
  props: TimelineProps<Row>,
  index: number,
  proposed: Preview['proposed'],
): RowBarsState<LayoutBar> {
  if (index < 0 || index >= props.rowCount) return { status: 'empty' }
  return barsState(
    props.getRow(index),
    props.rangeStart,
    props.rangeEnd,
    proposed,
  )
}
function barsState(
  row: TimelineRow | undefined,
  rangeStart: CalendarDate,
  rangeEnd: CalendarDate,
  proposed: Preview['proposed'],
): RowBarsState<LayoutBar> {
  if (!row) return { status: 'unloaded' }
  if (row.kind === 'group') return { status: 'empty' }
  const shown = row.kind === 'lane' ? row.bars : row.bar && [row.bar]
  if (!shown) return { status: 'empty' }
  const bars = clipBarsForLayout(
    row.kind === 'lane'
      ? shown
      : shown.map((bar) => shownBar(bar, proposed, undefined)),
    rangeStart,
    rangeEnd,
  )
  return bars.length > 0 ? { status: 'bars', bars } : { status: 'empty' }
}
function getRowIdentity<Row>(
  props: TimelineProps<Row>,
  index: number,
): { readonly id: string; readonly isGroup: boolean } | undefined {
  if (index < 0 || index >= props.rowCount) return undefined
  const row = props.getRow(index)
  return row === undefined
    ? undefined
    : { id: row.id, isGroup: row.kind === 'group' }
}

const noLines: readonly TimelineDependency[] = []
function useTimeline<Row>(props: TimelineProps<Row>) {
  const {
    mode,
    scale,
    rangeStart,
    rangeEnd,
    today,
    calendar,
    rowCount,
    resultKey,
    layoutRevision,
    split,
    rowKind,
  } = props
  const proposal = props.scheduling?.proposal
  const { proposed } = useMemo(
    () => ({
      proposed: proposalDates(proposal, rowCount, props.getRow),
      layoutRevision,
      resultKey,
    }),
    [proposal, rowCount, props.getRow, layoutRevision, resultKey],
  )
  const density = useDensity()
  const showTimeline = mode !== 'table'
  const prefix = useId()
  const activeDescId = prefix + '-active-desc'
  const pane = useTimelineFocus()
  const tableFocus = useGridFocus()
  const gridConfig = props.rowKind === 'item' ? props.grid : undefined
  const bulkBar = gridConfig?.bulkBar
  const bulkOpen = !!(
    gridConfig &&
    bulkBar &&
    selectedCount(gridConfig.selection, gridConfig.itemCount)
  )
  const bulkProbe = useObservedRef<HTMLDivElement>()
  const bulkHeight = useRect(bulkProbe.node).height
  const card = useTimelineCard()
  const verticalScroll = useObservedRef<HTMLDivElement>()
  const timelineViewport = useObservedRef<HTMLDivElement>()
  const timelineStrip = useObservedRef<HTMLDivElement>()
  const gridStrip = useObservedRef<HTMLDivElement>()
  const headerProbe = useObservedRef<HTMLDivElement>()
  const tableHeaderProbe = useObservedRef<HTMLDivElement>()
  const rowProbe = useObservedRef<HTMLDivElement>()
  const groupProbe = useObservedRef<HTMLDivElement>()
  const barProbe = useObservedRef<HTMLDivElement>()
  const gapProbe = useObservedRef<HTMLDivElement>()
  const padProbe = useObservedRef<HTMLDivElement>()
  const paneMinProbe = useObservedRef<HTMLDivElement>()
  const dividerProbe = useObservedRef<HTMLDivElement>()
  const laneHeaderProbe = useObservedRef<HTMLDivElement>()
  const separatorRef = useRef<HTMLDivElement>(null)
  const [splitCollapsed, setSplitCollapsed] = useState(false)
  const [splitMenuOpen, setSplitMenuOpen] = useState(false)
  const [gridLayout, setGridLayout] = useState<GridHorizontalLayout | null>(
    null,
  )
  const rangeKey =
    formatCalendarDate(rangeStart) + ':' + formatCalendarDate(rangeEnd)

  // Single bounded active row owner (-1 for embedded Grid header, 0..rowCount-1 for rows).
  const [trackedResultKey, setTrackedResultKey] = useState(resultKey)
  const [trackedRangeKey, setTrackedRangeKey] = useState(rangeKey)
  const [rawActiveRow, setRawActiveRow] = useState(rowCount > 0 ? 0 : -1)
  const [selectedBarId, setSelectedBarId] = useState<string>()
  const [selectedRowId, setSelectedRowId] = useState<string>()
  const [pendingMove, setPendingMove] = useState<BoundPendingMove | null>(null)
  const [lastMidpoint, setLastMidpoint] = useState<number>()
  if (trackedResultKey !== resultKey) {
    setTrackedResultKey(resultKey)
    setPendingMove(null)
    if (props.rowKind === 'lane' || !props.opened)
      setRawActiveRow(rowCount > 0 ? 0 : -1)
    setSelectedBarId(undefined)
    setSelectedRowId(undefined)
    setLastMidpoint(undefined)
  }
  if (trackedRangeKey !== rangeKey) {
    setTrackedRangeKey(rangeKey)
    setPendingMove(null)
    setLastMidpoint(undefined)
  }

  // Commit bounded cursor on shrink so later regrowth never resurrects an old row.
  if (rowCount <= 0) {
    if (rawActiveRow !== -1) {
      setRawActiveRow(-1)
      setSelectedBarId(undefined)
      setSelectedRowId(undefined)
      setLastMidpoint(undefined)
      setPendingMove(null)
    }
  } else if (rawActiveRow >= rowCount) {
    setRawActiveRow(rowCount - 1)
    setSelectedBarId(undefined)
    setSelectedRowId(undefined)
    setLastMidpoint(undefined)
  }
  const activeRow = rowCount <= 0 ? -1 : Math.min(rawActiveRow, rowCount - 1)
  const verticalRect = useRect(verticalScroll.node)
  const viewportRect = useRect(timelineViewport.node)
  const headerRect = useRect(headerProbe.node)
  const tableHeaderRect = useRect(tableHeaderProbe.node)
  const rowRect = useRect(rowProbe.node)
  const groupRect = useRect(groupProbe.node)
  const barProbeRect = useRect(barProbe.node)
  const gapProbeRect = useRect(gapProbe.node)
  const padProbeRect = useRect(padProbe.node)
  const paneMinRect = useRect(paneMinProbe.node)
  const dividerRect = useRect(dividerProbe.node)
  const laneHeaderRect = useRect(laneHeaderProbe.node)
  const headerHeight =
    mode === 'table' ? tableHeaderRect.height : headerRect.height
  const rowHeight = rowRect.height
  const groupHeight = groupRect.height
  const barHeight = barProbeRect.height
  const barGap = gapProbeRect.height
  const lanePadY = padProbeRect.height
  const dividerWidth = dividerRect.width
  const trailingMinWidth = paneMinRect.width
  const laneHeaderMinHeight = laneHeaderRect.height
  const laneMetrics: MeasuredLaneMetrics = useMemo(
    () => ({
      barHeight,
      gap: barGap,
      padY: lanePadY,
      minHeight: Math.max(rowHeight, laneHeaderMinHeight),
    }),
    [barHeight, barGap, lanePadY, rowHeight, laneHeaderMinHeight],
  )
  const verticalMetricsReady =
    (!bulkBar || bulkHeight > 0) &&
    verticalRect.height > 0 &&
    headerHeight > 0 &&
    rowHeight > 0 &&
    groupHeight > 0 &&
    barHeight > 0 &&
    (rowKind === 'item' ||
      (barGap > 0 && lanePadY > 0 && laneHeaderMinHeight > 0))
  const visibleHeight =
    verticalMetricsReady && verticalRect.height > headerHeight
      ? verticalRect.height - headerHeight
      : 0

  // Cheap O(1) estimate per row kind: never calls getRow or packIntervals for unmounted rows.
  const estimateRowSize = useCallback(
    () => (rowKind === 'lane' ? laneRowHeight(1, laneMetrics) : rowHeight),
    [rowKind, laneMetrics, rowHeight],
  )
  const activePending =
    pendingMove?.resultKey === resultKey && pendingMove.rangeKey === rangeKey
      ? pendingMove
      : null
  const retainRow =
    activePending !== null && rowCount > 0
      ? Math.max(0, Math.min(rowCount - 1, activePending.move.targetRow))
      : activeRow >= 0 && activeRow < rowCount
        ? activeRow
        : -1
  const { getRow } = props
  const dependencies =
    props.dependencies ?? (props.scheduling?.links ? noLines : undefined)
  const index = useMemo(
    () =>
      dependencies
        ? {
            ...indexDependencies(dependencies, rowCount, getRow),
            resultKey,
            layoutRevision,
          }
        : undefined,
    [dependencies, rowCount, getRow, resultKey, layoutRevision],
  )
  const indices = useMemo(() => {
    if (!dependencies) return undefined
    const rows = new Set<number>()
    for (const { from, to } of dependencies) {
      if (from.row !== undefined) rows.add(from.row)
      if (to.row !== undefined) rows.add(to.row)
    }
    return rows
  }, [dependencies])
  const vertical = useWindow(
    verticalScroll.node,
    rowCount,
    retainRow,
    estimateRowSize,
    overscan,
    visibleHeight,
    false,
    [
      resultKey,
      density,
      rowKind,
      headerHeight,
      rowHeight,
      groupHeight,
      barHeight,
      barGap,
      lanePadY,
      laneHeaderMinHeight,
      rangeKey,
    ].join('|'),
    undefined,
    indices,
    bulkBar ? bulkHeight : 0,
  )
  // Other rows keep the sizes that are known, so the page stays where it is.
  useLayoutEffect(() => {
    vertical.axis.measureMounted()
  }, [vertical.axis, layoutRevision])
  const { start, end } =
    vertical.view.range === null
      ? { start: 0, end: 0 }
      : windowRange(vertical.view.range, rowCount)
  const reportRange = useEffectEvent((from: number, to: number) => {
    props.onRangeChange(from, to)
  })
  const fits = visibleHeight > 0 && vertical.view.totalSize <= visibleHeight
  const ready =
    visibleHeight > 0 &&
    vertical.view.count === rowCount &&
    (rowCount === 0 ||
      (vertical.view.range !== null &&
        (!fits || vertical.view.range.startIndex === 0)))
  // Report the first window once per resultKey even when bounds match the prior result.
  useEffect(() => {
    if (ready) reportRange(start, end)
  }, [start, end, ready, resultKey])
  const handleProbe = useObservedRef<HTMLDivElement>()
  const handleSize = useRect(handleProbe.node)
  const handleSpace = props.scheduling?.links ? handleSize.height : 0
  const horizontalViewportWidth = showTimeline ? viewportRect.width : 0
  const dayWidth = stretchedDayWidth(
    scale,
    rangeStart,
    rangeEnd,
    horizontalViewportWidth - handleSpace,
  )
  const ticks = useMemo(
    () =>
      showTimeline
        ? generateTicks(
            rangeStart,
            rangeEnd,
            scale,
            dayWidth,
            today,
            calendar.isNonWorking,
          )
        : { upper: [], lower: [] },
    [showTimeline, rangeStart, rangeEnd, scale, dayWidth, today, calendar],
  )
  const nonWorking = useMemo(
    () =>
      showTimeline
        ? nonWorkingSpans(
            rangeStart,
            rangeEnd,
            scale,
            dayWidth,
            calendar.isNonWorking,
          )
        : [],
    [showTimeline, rangeStart, rangeEnd, scale, dayWidth, calendar],
  )
  const timeWidth = showTimeline
    ? totalTimelineWidth(rangeStart, rangeEnd, dayWidth)
    : 0
  const canvasWidth = showTimeline
    ? Math.max(horizontalViewportWidth, timeWidth + handleSpace)
    : 0
  const todayX = showTimeline
    ? todayLineX(today, rangeStart, rangeEnd, dayWidth)
    : null
  const estimateTickWidth = useCallback(
    (index: number) => {
      const tick = ticks.lower.at(index)
      if (tick === undefined) throw RangeError('TIMELINE_TICK_INDEX')
      return tick.width
    },
    [ticks.lower],
  )
  function applyTimelineX(offset: number) {
    if (timelineViewport.node) setTimelineX(timelineViewport.node, -offset)
  }
  useLayoutEffect(() => {
    if (timelineViewport.node) setTimelineX(timelineViewport.node, 0)
  }, [timelineViewport.node])
  const horizontal = useWindow(
    showTimeline ? timelineStrip.node : null,
    showTimeline ? ticks.lower.length : 0,
    -1,
    estimateTickWidth,
    horizontalOverscan,
    horizontalViewportWidth,
    true,
    [scale, rangeKey, ticks.lower.length, timeWidth].join('|'),
    showTimeline ? applyTimelineX : undefined,
  )
  const visibleSpan = useMemo(() => {
    if (!showTimeline || horizontalViewportWidth <= 0) return null
    const first = horizontal.view.items.at(0)
    const last = horizontal.view.items.at(-1)
    if (first === undefined || last === undefined) return null
    return { start: first.start, end: last.end }
  }, [showTimeline, horizontalViewportWidth, horizontal.view.items])
  const visibleLower = useMemo(() => {
    if (!showTimeline || visibleSpan === null) return []
    return horizontal.view.items.flatMap((item) => {
      const tick = ticks.lower.at(item.index)
      return tick === undefined ? [] : [tick]
    })
  }, [showTimeline, visibleSpan, horizontal.view.items, ticks.lower])
  const visibleNonWorking = useMemo(() => {
    if (!showTimeline || visibleSpan === null) return []
    return nonWorking.filter(
      (span) =>
        span.x + span.width >= visibleSpan.start && span.x <= visibleSpan.end,
    )
  }, [showTimeline, visibleSpan, nonWorking])

  const getLayout = useCallback(
    (index: number) => {
      const row = getRow(index)
      return row?.kind === 'lane'
        ? layoutLane(
            row,
            rangeStart,
            rangeEnd,
            dayWidth,
            Math.max(canvasWidth, timeWidth, 1),
            laneMetrics,
          )
        : row
    },
    [
      getRow,
      rangeStart,
      rangeEnd,
      dayWidth,
      canvasWidth,
      timeWidth,
      laneMetrics,
    ],
  )
  const mountedRows = useMountedRows(
    showTimeline && verticalMetricsReady ? vertical.view.items : noRows,
    rowCount,
    getLayout,
    resultKey,
    layoutRevision,
    activeRow,
  )
  const sharedGrid =
    mode === 'split' && !splitCollapsed && verticalMetricsReady
      ? gridConfig
      : undefined
  const gridRows = useMountedRows(
    sharedGrid ? vertical.view.items : noRows,
    rowCount,
    sharedGrid?.getRow ?? noGridRow,
    resultKey,
    layoutRevision,
    sharedGrid ? activeRow : -1,
  )
  const activeLayout = mountedRows.get(activeRow)
  const activeSource =
    activeLayout?.kind === 'lane' ? activeLayout.row : activeLayout
  const activeLaneRow = activeSource?.kind === 'lane' ? activeSource : undefined
  // Clear the selection when the row changes or becomes unavailable.
  if (pendingMove === null) {
    if (
      activeRow < 0 ||
      activeSource === undefined ||
      activeSource.kind === 'group'
    ) {
      if (
        selectedBarId !== undefined ||
        selectedRowId !== undefined ||
        lastMidpoint !== undefined
      ) {
        setSelectedBarId(undefined)
        setSelectedRowId(undefined)
        setLastMidpoint(undefined)
      }
    } else if (
      selectedRowId !== undefined &&
      activeSource.id !== selectedRowId
    ) {
      setSelectedRowId(activeSource.id)
      setSelectedBarId(undefined)
      setLastMidpoint(undefined)
    } else if (selectedBarId !== undefined) {
      const state = barsState(activeSource, rangeStart, rangeEnd, proposed)
      if (
        state.status !== 'bars' ||
        !state.bars.some((entry) => entry.id === selectedBarId)
      ) {
        setSelectedBarId(undefined)
      }
    }
  }

  // Skip active bar work in table mode; resolve strictly on activeRow with clipped layout dates.
  const activeLayoutBar = useMemo(() => {
    if (!showTimeline || activeRow < 0 || activeRow >= rowCount)
      return undefined
    const state = barsState(activeSource, rangeStart, rangeEnd, proposed)
    if (state.status !== 'bars') return undefined
    const ordered = sortBarsByTime(state.bars)
    if (selectedBarId !== undefined) {
      const exact = ordered.find((entry) => entry.id === selectedBarId)
      if (exact !== undefined) return exact
    }
    if (lastMidpoint !== undefined && Number.isFinite(lastMidpoint))
      return findNearestBar(ordered, lastMidpoint)
    return ordered.at(0)
  }, [
    showTimeline,
    activeRow,
    rowCount,
    activeSource,
    rangeStart,
    rangeEnd,
    selectedBarId,
    lastMidpoint,
    proposed,
  ])
  const activeBar = activeLayoutBar?.bar
  const rawLeadingMin =
    rowKind === 'item' && gridLayout !== null
      ? Math.max(split.min, gridLayout.minWidth)
      : split.min
  const usableWidth = verticalRect.width
  const maxAvailableLeading =
    usableWidth > 0 && dividerWidth > 0 && trailingMinWidth > 0
      ? Math.max(0, usableWidth - dividerWidth - trailingMinWidth)
      : null
  const effectiveSplitMin =
    maxAvailableLeading !== null
      ? Math.min(rawLeadingMin, maxAvailableLeading)
      : rawLeadingMin
  const effectiveSplitMax =
    maxAvailableLeading !== null
      ? Math.max(effectiveSplitMin, Math.min(split.max, maxAvailableLeading))
      : Math.max(effectiveSplitMin, split.max)
  const effectivePaneWidth = Math.max(
    effectiveSplitMin,
    Math.min(effectiveSplitMax, split.width),
  )
  const sharedVertical: GridSharedVertical = useMemo(
    () => ({
      visibleHeight,
      offsets: vertical.offsets,
      view: vertical.view,
      measureElement: vertical.axis.measureElement,
      scrollToIndex: vertical.axis.scrollToIndex,
      scrollToOffset: vertical.axis.scrollToOffset,
      revealItemSubRange: vertical.axis.revealItemSubRange,
    }),
    [visibleHeight, vertical.view, vertical.axis, vertical.offsets],
  )
  return {
    proposed,
    indices,
    index,
    start,
    end,
    showTimeline,
    prefix,
    activeDescId,
    rangeKey,
    pane,
    tableFocus,
    bulkOpen,
    bulkBar,
    gridConfig,
    bulkProbe,
    card,
    verticalScroll,
    timelineViewport,
    timelineStrip,
    gridStrip,
    headerProbe,
    tableHeaderProbe,
    rowProbe,
    groupProbe,
    barProbe,
    gapProbe,
    padProbe,
    paneMinProbe,
    dividerProbe,
    laneHeaderProbe,
    separatorRef,
    splitCollapsed,
    setSplitCollapsed,
    splitMenuOpen,
    setSplitMenuOpen,
    gridLayout,
    setGridLayout,
    activeRow,
    setRawActiveRow,
    setSelectedBarId,
    setSelectedRowId,
    pendingMove: activePending,
    setPendingMove,
    setLastMidpoint,
    verticalRect,
    headerHeight,
    visibleHeight,
    rowHeight,
    barHeight,
    laneMetrics,
    verticalMetricsReady,
    vertical,
    horizontal,
    horizontalViewportWidth,
    handleProbe,
    handleOffset: handleSize.width,
    canvasWidth,
    dayWidth,
    todayX,
    visibleSpan,
    upperTicks: ticks.upper,
    visibleLower,
    visibleNonWorking,
    activeBar,
    activeSource,
    mountedRows,
    gridRows,
    activeLaneRow,
    effectiveSplitMin,
    effectiveSplitMax,
    effectivePaneWidth,
    sharedVertical,
  }
}

type DependencyLayerProps = {
  linkSession: LinkSession
  linkLayout: LinkLayout
  session: ScheduleSession | undefined
  proposed: Preview['proposed']
  dependencyIndex: ReturnType<typeof indexDependencies>
  windowStart: number
  windowEnd: number
  highlight: string | undefined
  positions: ReadonlyMap<number, WindowItem>
  origin: number
  height: number
  rangeStart: CalendarDate
  rangeEnd: CalendarDate
  dayWidth: number
  barHeight: number
  diamondSize: number
  canvasWidth: number
}
function routeLines({
  preview,
  dependencyIndex,
  windowStart,
  windowEnd,
  highlight,
  base,
  positions,
  origin,
  rangeStart,
  rangeEnd,
  dayWidth,
  barHeight,
  diamondSize,
}: Omit<
  DependencyLayerProps,
  | 'canvasWidth'
  | 'height'
  | 'session'
  | 'proposed'
  | 'linkSession'
  | 'linkLayout'
> & { preview: Preview; base: ReturnType<typeof selectDependencies> }) {
  const selected = selectDependencies(
    dependencyIndex,
    windowStart,
    windowEnd,
    highlight,
    base,
  )
  function row(i: number) {
    const item = positions.get(i)
    if (!item) throw Error('TIMELINE_DEPENDENCY_ROW')
    return { start: item.start - origin, size: item.size }
  }
  const layout = { rangeStart, rangeEnd, dayWidth, barHeight, diamondSize, row }
  function path(line: (typeof selected)[number]) {
    const highlighted =
      line.proposed === true ||
      line.from.barId === highlight ||
      line.to.barId === highlight
    return {
      id: line.id,
      proposed: line.proposed,
      critical: line.critical,
      violated: line.violated,
      highlighted,
      ...drawDependency(
        {
          ...line,
          from: shownEndpoint(line.from, preview),
          to: shownEndpoint(line.to, preview),
        },
        layout,
        highlighted,
      ),
    }
  }
  return selected.map(path)
}
const DependencyLayer = memo(function DependencyLayer({
  linkSession,
  linkLayout,
  session,
  proposed,
  dependencyIndex,
  windowStart,
  windowEnd,
  highlight,
  positions,
  origin,
  height,
  rangeStart,
  rangeEnd,
  dayWidth,
  barHeight,
  diamondSize,
  canvasWidth,
}: DependencyLayerProps) {
  const base = useMemo(
    () =>
      selectDependencies(dependencyIndex, windowStart, windowEnd, undefined),
    [dependencyIndex, windowStart, windowEnd],
  )
  const linking = useSyncExternalStore(linkSession.subscribe, linkSession.read)
  const draft = useScheduleSnapshot(session).drag?.draft
  function calculateLines() {
    return routeLines({
      preview: { proposed, draft },
      dependencyIndex,
      windowStart,
      windowEnd,
      highlight,
      base,
      positions,
      origin,
      rangeStart,
      rangeEnd,
      dayWidth,
      barHeight,
      diamondSize,
    })
  }
  function layerRef(node: HTMLDivElement | null) {
    if (!node) return
    setTimelineWidth(node, canvasWidth)
    setTimelineHeight(node, height)
    setLaneY(node, origin)
  }
  return (
    <TimelineLinks
      draft={draftLine(linking, linkLayout, origin)}
      lines={calculateLines()}
      highlighting={highlight !== undefined}
      layerRef={layerRef}
    />
  )
})

export function Timeline<Row = never>(props: TimelineProps<Row>) {
  const {
    label,
    mode,
    scale,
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
  } = props
  const reducedMotion = usePrefersReducedMotion()
  const state = useTimeline(props)
  const {
    proposed,
    showTimeline,
    prefix,
    activeDescId,
    rangeKey,
    pane,
    tableFocus,
    bulkOpen,
    bulkBar,
    gridConfig,
    bulkProbe,
    card,
    verticalScroll,
    timelineViewport,
    timelineStrip,
    gridStrip,
    headerProbe,
    tableHeaderProbe,
    rowProbe,
    groupProbe,
    barProbe,
    gapProbe,
    padProbe,
    paneMinProbe,
    dividerProbe,
    laneHeaderProbe,
    separatorRef,
    splitCollapsed,
    setSplitCollapsed,
    splitMenuOpen,
    setSplitMenuOpen,
    gridLayout,
    setGridLayout,
    activeRow,
    setRawActiveRow,
    setSelectedBarId,
    setSelectedRowId,
    pendingMove,
    setPendingMove,
    setLastMidpoint,
    verticalRect,
    headerHeight,
    visibleHeight,
    rowHeight,
    barHeight,
    laneMetrics,
    verticalMetricsReady,
    vertical,
    horizontal,
    horizontalViewportWidth,
    handleProbe,
    handleOffset,
    canvasWidth,
    dayWidth,
    todayX,
    visibleSpan,
    upperTicks,
    visibleLower,
    visibleNonWorking,
    activeBar,
    activeSource,
    mountedRows,
    gridRows,
    activeLaneRow,
    effectiveSplitMin,
    effectiveSplitMax,
    effectivePaneWidth,
    sharedVertical,
  } = state
  const opened = props.rowKind === 'item' ? props.opened : undefined
  const chartOnly = mode === 'timeline' || (mode === 'split' && splitCollapsed)
  // Only items have a table beside the chart.
  const focusNode =
    chartOnly || props.rowKind !== 'item' ? pane.node : tableFocus.node
  useImperativeHandle<HTMLElement | null, HTMLElement | null>(
    props.focusRef,
    () => focusNode,
    [focusNode],
  )
  const { scheduling, calendar } = props
  const proposal = scheduling?.proposal
  const [session] = useState(createScheduleSession)
  const [picker, setPicker] = useState<{
    id: string
    result: string
    focusVisible: boolean
    // For the first dates of an item: the day it stands at, and whether a person pressed it.
    empty?: { day: CalendarDate; pressed: boolean }
  }>()
  const [restoreFocus, setRestoreFocus] = useState<{ focusVisible: boolean }>()
  const focusAfterClose = useEffectEvent((focusVisible: boolean) => {
    pane.focus(focusVisible)
  })
  useLayoutEffect(() => {
    if (restoreFocus !== undefined) focusAfterClose(restoreFocus.focusVisible)
  }, [restoreFocus])
  const anchor = useObservedRef()
  // The active item without dates, while a person can give it some.
  const emptyId =
    scheduling &&
    activeSource?.kind === 'item' &&
    !activeSource.bar &&
    activeSource.unscheduled
      ? activeSource.id
      : undefined
  const editableId =
    !showTimeline || !scheduling || proposal
      ? undefined
      : activeBar?.editable === true
        ? activeBar.id
        : emptyId
  // An item can get its dates from somebody else meanwhile.
  function stillEditable(id: string, result: string, empty: boolean) {
    return (
      id === editableId &&
      result === resultKey &&
      empty === (emptyId !== undefined)
    )
  }
  if (
    picker &&
    !stillEditable(picker.id, picker.result, picker.empty !== undefined)
  )
    setPicker(undefined)
  useLayoutEffect(() => {
    const drag = session.read().drag
    if (
      drag &&
      !stillEditable(drag.bar.id, drag.resultKey, drag.grab !== undefined)
    )
      session.send({ type: 'cancel' })
  })
  function pressEmpty(
    ...[row, id, day, grab, pointerId, x, y]: Parameters<PressEmpty>
  ) {
    if (!scheduling || proposal || linking.session.read()) return
    card.closeWithoutRestore()
    handleGridRowChange(row)
    session.send({
      type: 'press',
      bar: { id, start: day, end: day },
      grab,
      part: 'bar',
      row,
      resultKey,
      pointerId,
      x,
      y,
      offset: horizontal.offsets.getSnapshot(),
    })
  }
  function pickEmpty(...[row, id, day]: Parameters<PickEmpty>) {
    if (!scheduling || proposal) return
    const pressed = day !== undefined
    card.closeWithoutRestore()
    handleGridRowChange(row)
    // A pressed row is in view. The active one can have left it.
    if (!pressed) vertical.axis.scrollToIndex(row, 'auto')
    setRestoreFocus(undefined)
    setPicker({
      id,
      result: resultKey,
      focusVisible: !pressed,
      empty: { day: day ?? middleDay(), pressed },
    })
  }
  // Today, or the middle of what is visible.
  function middleDay() {
    const from = horizontal.offsets.getSnapshot()
    if (
      todayX !== null &&
      todayX >= from &&
      todayX <= from + horizontalViewportWidth
    )
      return props.today
    const days = Math.floor((from + horizontalViewportWidth / 2) / dayWidth)
    return dateFromDayNumber(
      Math.min(dayNumber(rangeEnd), dayNumber(rangeStart) + days),
    )
  }
  function startPicker(row: number, bar: TimelineBar, focusVisible: boolean) {
    if (!scheduling || proposal || bar.editable !== true) return
    const clipped = clipBarsForLayout([bar], rangeStart, rangeEnd).at(0)
    if (!clipped) return
    card.closeWithoutRestore()
    selectBar(row, clipped, true)
    setRestoreFocus(undefined)
    setPicker({ id: bar.id, result: resultKey, focusVisible })
  }
  function submit(change: TimelineLinkChange, focusVisible: boolean) {
    card.closeWithoutRestore()
    setRestoreFocus({ focusVisible })
    scheduling?.links?.onChange(change)
  }
  function showPicker() {
    if (!picker || !anchor.node || !scheduling) return null
    const { focusVisible, id, empty } = picker
    const bar = empty ? { id } : activeBar
    if (!bar) return null
    function close(restore: boolean) {
      setPicker(undefined)
      if (restore) setRestoreFocus({ focusVisible })
    }
    function reveal() {
      if (activeBar) revealBar(activeRow, activeBar)
      else vertical.axis.scrollToIndex(activeRow, 'auto')
    }
    return (
      <SchedulePicker
        bar={bar}
        pressed={empty?.pressed === true ? empty.day : undefined}
        anchor={anchor.node}
        scheduling={scheduling}
        today={props.today}
        calendar={calendar}
        onClose={close}
        onReveal={reveal}
      />
    )
  }
  function movePointer(
    type: 'move' | 'drop',
    pointerId: number,
    x: number,
    y: number,
    offset = horizontal.offsets.getSnapshot(),
  ) {
    const drag = session.read().drag
    if (!drag || drag.pointerId !== pointerId) return
    const change = session.send({
      type,
      pointerId,
      x,
      y,
      offset,
      dayWidth,
      calendar,
      rangeStart,
      rangeEnd,
    })
    if (!drag.draft && session.read().drag?.draft) {
      card.close()
      pane.focus(false)
    }
    if (change) scheduling?.onChange(change)
    return !!(drag.draft ?? session.read().drag?.draft ?? change)
  }
  function scrollDraft(delta: number) {
    const { drag, pointer } = session.read()
    if (!drag?.draft || !pointer) return false
    const offset = horizontal.offsets.getSnapshot()
    const next = Math.max(
      0,
      Math.min(
        canvasWidth - horizontalViewportWidth,
        offset + Math.round(delta),
      ),
    )
    if (next === offset) return false
    horizontal.axis.scrollToOffset(next)
    movePointer('move', pointer.pointerId, pointer.x, pointer.y, next)
    return true
  }
  const diamond = useObservedRef<HTMLDivElement>()
  const diamondSize = useRect(diamond.node).width
  const { index: dependencyIndex, start: windowStart, end: windowEnd } = state
  const { measurements, items } = vertical.view
  const top = items.find((item) => item.index === windowStart)?.start
  const bottom = items.find((item) => item.index === windowEnd - 1)?.end
  const links =
    showTimeline && !proposal && !picker ? scheduling?.links : undefined
  function linkLayout() {
    return {
      items,
      canvasWidth,
      rangeStart,
      rangeEnd,
      dayWidth,
      barHeight,
      diamondSize,
      handleOffset,
    }
  }
  function linkInput() {
    return {
      links,
      viewport: verticalScroll.node,
      bounds: {
        left: verticalRect.width - horizontalViewportWidth,
        top: headerHeight,
        width: horizontalViewportWidth,
        height: visibleHeight,
      },
      horizontal,
      vertical,
      layout: linkLayout(),
      resultKey,
      getRow: props.getRow,
      byBar: dependencyIndex?.byBar,
      schedule: session,
      activate({ bar, row }: LinkBar) {
        const clipped = clipBarsForLayout([bar], rangeStart, rangeEnd).at(0)
        if (clipped) selectBar(row, clipped)
        card.dismissHover()
        card.closeWithoutRestore()
        pane.focus(false)
      },
    }
  }
  const linking = useLinkSession(linkInput())
  function renderLinks(hover: string | undefined, focused: boolean) {
    if (
      !dependencyIndex ||
      !measurements ||
      !sameIndices(vertical.view.measuredIndices, state.indices) ||
      top === undefined ||
      bottom === undefined ||
      !diamondSize ||
      !barHeight
    )
      return null
    const origin = top
    const height = bottom - origin
    const positions = measurements
    const highlight =
      hover ?? (focused && pendingMove === null ? activeBar?.id : undefined)
    return (
      <DependencyLayer
        linkSession={linking.session}
        linkLayout={linkLayout()}
        proposed={proposed}
        session={scheduling ? session : undefined}
        dependencyIndex={dependencyIndex}
        windowStart={windowStart}
        windowEnd={windowEnd}
        highlight={highlight}
        positions={positions}
        origin={origin}
        height={height}
        rangeStart={rangeStart}
        rangeEnd={rangeEnd}
        dayWidth={dayWidth}
        barHeight={barHeight}
        diamondSize={diamondSize}
        canvasWidth={canvasWidth}
      />
    )
  }
  function barVerticalSubRange(
    row: number,
    barId: string,
  ): { readonly start: number; readonly end: number } | null {
    if (barHeight <= 0 || rowHeight <= 0) return null
    if (props.rowKind === 'item') {
      const y = itemBarY(rowHeight, barHeight)
      return { start: y, end: y + barHeight }
    }
    const mounted = mountedRows.get(row)
    if (mounted?.kind === 'lane') {
      const entry = mounted.positioned.find((item) => item.bar.id === barId)
      if (entry !== undefined) {
        const y = barSubLaneY(entry.lane, laneMetrics)
        return { start: y, end: y + barHeight }
      }
    }
    const laneRow = props.getRow(row)
    if (laneRow === undefined) return null
    const layoutBars = clipBarsForLayout(laneRow.bars, rangeStart, rangeEnd)
    const packed = packIntervals(layoutBars)
    const found = packed.items.find((entry) => entry.item.bar.id === barId)
    if (found === undefined) return null
    const y = barSubLaneY(found.lane, laneMetrics)
    return { start: y, end: y + barHeight }
  }
  function revealBar(row: number, bar: TimelineBar) {
    if (row >= 0 && row < rowCount) {
      const sub = barVerticalSubRange(row, bar.id)
      if (sub !== null)
        vertical.axis.revealItemSubRange(row, sub.start, sub.end)
      else vertical.axis.scrollToIndex(row, 'auto')
    }
    if (!showTimeline || horizontalViewportWidth <= 0) return
    const paint = computeBarGeometry(
      shownBar(bar, proposed, session.read().drag?.draft),
      rangeStart,
      rangeEnd,
      dayWidth,
    )
    if (paint === null) return
    const hit = hitRegion(paint, Math.max(canvasWidth, 1))
    horizontal.axis.revealRange(
      Math.min(paint.x, hit.x),
      Math.max(paint.x + paint.width, hit.x + hit.width),
    )
  }

  // Re-anchor active bar after density or root font-size changes.
  const anchorVertical = useEffectEvent(() => {
    if (activeRow < 0 || activeRow >= rowCount) return
    if (activeBar !== undefined) revealBar(activeRow, activeBar)
    else vertical.axis.scrollToIndex(activeRow, 'auto')
  })
  useLayoutEffect(() => {
    if (verticalMetricsReady) anchorVertical()
  }, [verticalMetricsReady, rowHeight, barHeight, laneMetrics.minHeight])

  // The embedded grid waits for its editor before moving the shared row.
  const [followOpened] = useState(createOpenedTracker)
  const blocked =
    visibleHeight <= 0 || vertical.view.count !== rowCount || !!picker
  const follow = useEffectEvent(() => {
    if (!chartOnly) return
    if (
      !followOpened(opened?.id, blocked) ||
      !opened ||
      opened.index === activeRow
    )
      return
    handleGridRowChange(opened.index)
    vertical.axis.scrollToIndex(opened.index, 'auto')
  })
  useLayoutEffect(() => {
    follow()
  }, [chartOnly, opened?.id, blocked])

  // Reveal active bar on target change or once a newly shown timeline viewport finishes measuring.
  const [revealTracker] = useState(createRevealTracker)
  const [viewpoint] = useState(createViewpoint)
  const revealReady =
    showTimeline && horizontalViewportWidth > 0 && verticalMetricsReady
  // Loading a bar into an item row is not a navigation.
  function revealKey(row: number, barId = '') {
    return rowKind === 'item'
      ? row
      : resultKey + '|' + String(row) + '|' + barId
  }
  function revealTarget() {
    return {
      key: revealKey(activeRow, activeBar?.id),
      row: activeRow,
      loaded:
        activeRow >= 0 && (rowKind === 'item' || activeSource !== undefined),
    }
  }
  const syncReveal = useEffectEvent(() => {
    revealTracker.sync(
      showTimeline,
      revealReady,
      revealTarget(),
      rowCount,
      () => {
        if (
          !linking.session.read() &&
          activeRow >= 0 &&
          activeBar !== undefined
        )
          revealBar(activeRow, activeBar)
      },
    )
  })
  const activeBarIdKey = activeBar?.id
  useEffect(() => {
    syncReveal()
  }, [
    showTimeline,
    horizontalViewportWidth,
    verticalMetricsReady,
    resultKey,
    activeRow,
    activeBarIdKey,
    mode,
    splitCollapsed,
  ])

  // Resolve pending keyboard movement across unloaded rows once data or layoutRevision updates.
  const applyResolvedPending = useEffectEvent(() => {
    if (pendingMove === null) return
    const resolution = resolveBoundPendingMove(
      pendingMove,
      resultKey,
      rangeKey,
      rowCount,
      (row) => getRowBarsState(props, row, proposed),
    )
    if (resolution.kind === 'cancel') {
      setPendingMove(null)
      return
    }
    if (resolution.kind === 'restore') {
      setPendingMove(null)
      setRawActiveRow(resolution.row)
      setSelectedBarId(resolution.barId)
      const meta = getRowIdentity(props, resolution.row)
      setSelectedRowId(meta?.id)
      if (resolution.row >= 0 && resolution.row < rowCount)
        vertical.axis.scrollToIndex(resolution.row, 'auto')
      return
    }
    if (resolution.kind === 'pending') {
      if (resolution.pending.move.targetRow !== pendingMove.move.targetRow) {
        setPendingMove(resolution.pending)
        vertical.axis.scrollToIndex(resolution.pending.move.targetRow, 'auto')
      }
      return
    }
    setPendingMove(null)
    setRawActiveRow(resolution.row)
    setSelectedBarId(resolution.barId)
    const meta = getRowIdentity(props, resolution.row)
    setSelectedRowId(meta?.id)
    const rowState = getRowBarsState(props, resolution.row, proposed)
    if (rowState.status === 'bars') {
      const target = rowState.bars.find((b) => b.id === resolution.barId)
      if (target !== undefined) {
        setLastMidpoint(barMidpoint(target))
        revealBar(resolution.row, target.bar)
        return
      }
    }
    vertical.axis.scrollToIndex(resolution.row, 'auto')
  })
  useEffect(() => {
    if (pendingMove !== null) applyResolvedPending()
  }, [pendingMove, resultKey, layoutRevision, rowCount, props.getRow, rangeKey])
  function selectBar(row: number, layoutBar: LayoutBar, reveal = false) {
    setPendingMove(null)
    setRawActiveRow(row)
    setSelectedBarId(layoutBar.bar.id)
    const meta = getRowIdentity(props, row)
    setSelectedRowId(meta?.id)
    setLastMidpoint(barMidpoint(layoutBar))
    if (reveal) revealBar(row, layoutBar.bar)
  }
  function followLink(
    { row, barId }: { row: number; barId: string },
    focusVisible: boolean,
  ) {
    card.closeWithoutRestore()
    pane.focus(focusVisible)
    const target = getRowBarsState(props, row, proposed)
    if (target.status === 'bars') {
      const match = target.bars.find((entry) => entry.id === barId)
      if (match) selectBar(row, match, true)
    } else if (target.status === 'unloaded') {
      setPendingMove({
        resultKey,
        rangeKey,
        sourceRow: activeRow,
        sourceBarId: activeBar?.id,
        targetBarId: barId,
        move: {
          targetRow: row,
          direction: row > activeRow ? 1 : -1,
          targetMid: 0,
        },
      })
      vertical.axis.scrollToIndex(row, 'auto')
    }
  }
  function handleGridRowChange(row: number) {
    setPendingMove(null)
    setRawActiveRow(row)
    setSelectedBarId(undefined)
    const meta = getRowIdentity(props, row)
    setSelectedRowId(meta?.id)
  }
  function handleTimelineFocus() {
    if (session.read().drag || linking.session.read()) return
    if (pendingMove !== null) return
    if (activeRow >= 0 && activeBar !== undefined) {
      revealBar(activeRow, activeBar)
    } else if (activeRow >= 0 && activeRow < rowCount) {
      vertical.axis.scrollToIndex(activeRow, 'auto')
    }
  }
  function scrollToDays(offset: number, behavior: 'auto' | 'smooth') {
    const maxOffset = Math.max(0, canvasWidth - horizontalViewportWidth)
    const target = Math.max(0, Math.min(maxOffset, Math.round(offset)))
    // The next scale can come before the event of this scroll.
    if (behavior === 'auto') horizontal.restorePosition({ offset: target })
    else horizontal.axis.scrollToOffset(target, behavior)
  }
  function scrollToToday() {
    if (todayX === null) {
      viewpoint.wantToday()
      props.onShowToday?.()
      return
    }
    scrollToDays(
      todayX - horizontalViewportWidth / 2,
      reducedMotion ? 'auto' : 'smooth',
    )
  }
  const shown = {
    range: props.rangeId ?? rangeKey,
    start: rangeStart,
    dayWidth,
    todayX,
  }
  // Another scale goes on around the same days, another range starts over.
  const place = useEffectEvent(() => {
    const kept = viewpoint.follow(
      shown,
      horizontal.offsets.getSnapshot(),
      horizontalViewportWidth,
    )
    const asked = viewpoint.takeToday()
    if (kept !== undefined) {
      scrollToDays(kept, 'auto')
      return
    }
    if (props.startAtToday !== true && !asked) {
      if (!viewpoint.fresh()) scrollToDays(0, 'auto')
      revealTracker.follow()
      return
    }
    // Most of the first view shows what comes next.
    scrollToDays(
      todayX === null ? 0 : todayX - horizontalViewportWidth / 3,
      'auto',
    )
    // The first active bar would scroll the view away again.
    revealTracker.stay(revealTarget())
  })
  const measured = horizontalViewportWidth > 0 && timelineStrip.node !== null
  useLayoutEffect(() => {
    if (measured) place()
    else viewpoint.forget()
  }, [measured, scale, shown.range, viewpoint])
  useLayoutEffect(() => {
    if (measured) viewpoint.keep(shown)
  })
  const { onOpen: openItem, barColor } = props
  function openRow(id: string) {
    card.closeWithoutRestore()
    openItem?.(id)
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
    if (event.key === 'F2' && editableId !== undefined) {
      event.preventDefault()
      if (activeBar) startPicker(activeRow, activeBar, true)
      else pickEmpty(activeRow, editableId, undefined)
      return
    }
    const page =
      vertical.view.range === null
        ? 0
        : vertical.view.range.endIndex - vertical.view.range.startIndex + 1
    const action = navigateTimeline(
      event,
      activeRow,
      activeBar?.id,
      rowCount,
      page,
      (row) => getRowBarsState(props, row, proposed),
    )
    if (action === undefined) return
    event.preventDefault()
    if (action === 'close') {
      if (pendingMove !== null) {
        const restoredRow =
          rowCount <= 0
            ? -1
            : pendingMove.sourceRow < 0
              ? -1
              : Math.min(rowCount - 1, pendingMove.sourceRow)
        setPendingMove(null)
        setRawActiveRow(restoredRow)
        setSelectedBarId(
          restoredRow === pendingMove.sourceRow
            ? pendingMove.sourceBarId
            : undefined,
        )
        const meta = getRowIdentity(props, restoredRow)
        setSelectedRowId(meta?.id)
        if (restoredRow >= 0 && restoredRow < rowCount)
          vertical.axis.scrollToIndex(restoredRow, 'auto')
      }
      card.close()
      return
    }
    if (action === 'open' && openItem) {
      if (activeRow >= 0 && activeBar !== undefined)
        revealBar(activeRow, activeBar)
      const id =
        rowKind === 'item'
          ? getRowIdentity(props, activeRow)?.id
          : activeBar?.id
      if (id !== undefined) openRow(id)
      return
    }
    if (action === 'open' || action === 'details') {
      if (activeRow >= 0 && activeBar !== undefined) {
        revealBar(activeRow, activeBar)
        card.open(
          triggerDomId(prefix, activeRow, activeBar.id),
          detailFor(
            activeRow,
            activeBar,
            scheduling,
            resultKey,
            startPicker,
            submit,
          ),
        )
      }
      return
    }
    if (action.kind === 'pending') {
      setPendingMove({
        resultKey,
        rangeKey,
        sourceRow: activeRow,
        sourceBarId: activeBar?.id,
        move: action,
      })
      vertical.axis.scrollToIndex(action.targetRow, 'auto')
      return
    }
    setPendingMove(null)
    setRawActiveRow(action.row)
    setSelectedBarId(action.barId)
    const meta = getRowIdentity(props, action.row)
    setSelectedRowId(meta?.id)
    const targetState = getRowBarsState(props, action.row, proposed)
    if (targetState.status === 'bars') {
      const target = targetState.bars.find((b) => b.id === action.barId)
      if (target !== undefined) {
        setLastMidpoint(barMidpoint(target))
        revealBar(action.row, target.bar)
        return
      }
    }
    vertical.axis.scrollToIndex(action.row, 'auto')
  }
  const activeId = activeBar?.id ?? emptyId
  const activeBarId =
    pendingMove === null && activeRow >= 0 && activeId !== undefined
      ? barDomId(prefix, activeRow, activeId)
      : undefined
  const activeDescription = buildActiveDescription(activeLaneRow, activeBar)

  function selectCluster(rowIndex: number, member: LayoutBar) {
    selectBar(rowIndex, member)
    if (rowIndex >= 0 && rowIndex < rowCount) {
      const sub = barVerticalSubRange(rowIndex, member.bar.id)
      if (sub !== null)
        vertical.axis.revealItemSubRange(rowIndex, sub.start, sub.end)
      else vertical.axis.scrollToIndex(rowIndex, 'auto')
    }
    revealTracker.mark(revealReady, revealKey(rowIndex, member.bar.id))
    if (!showTimeline || horizontalViewportWidth <= 0) return
    const paint = computeBarGeometry(member.bar, rangeStart, rangeEnd, dayWidth)
    if (paint === null) return
    const maxOffset = Math.max(0, canvasWidth - horizontalViewportWidth)
    const rawTarget =
      paint.width >= horizontalViewportWidth
        ? paint.x
        : paint.center - horizontalViewportWidth / 2
    const target = Math.max(0, Math.min(maxOffset, Math.round(rawTarget)))
    horizontal.axis.scrollToOffset(target, reducedMotion ? 'auto' : 'smooth')
  }
  const onSelect = useRowEvent(selectBar)
  const onOpenRow = useRowEvent(openRow)
  const onSelectCluster = useRowEvent(selectCluster)
  const onPicker = useRowEvent(startPicker)
  const onSubmit = useRowEvent(submit)
  const onMove = useRowEvent(movePointer)
  const onPressEmpty = useRowEvent(pressEmpty)
  const onPickEmpty = useRowEvent(pickEmpty)
  const onScrollDraft = useRowEvent(scrollDraft)
  const mountedItems = verticalMetricsReady
    ? vertical.view.items.filter((item) => item.index < rowCount)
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
          active={index === activeRow}
          height={layout?.height ?? laneRowHeight(1, laneMetrics)}
          laneStatSeparator={laneStatSeparator}
        />
      )
    })
  }
  function renderTimelineRows() {
    return mountedItems.map(({ index, start }) => {
      const row = mountedRows.get(index)
      const active = index === activeRow
      const activeId = active ? activeBar?.id : undefined
      const describedById =
        active && activeDescription !== undefined ? activeDescId : undefined
      const layout = row?.kind === 'lane' ? row : undefined
      const height = layout?.height ?? laneRowHeight(1, laneMetrics)
      if (rowKind === 'item' && mode === 'split' && !splitCollapsed) {
        const gridRow = gridRows.get(index)
        const source = row?.kind === 'lane' ? row.row : row
        if (gridRow?.kind !== source?.kind || gridRow?.id !== source?.id)
          throw Error('TIMELINE_GRID_MISMATCH')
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
        visibleSpan,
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
              laneMetrics={laneMetrics}
              measureElement={vertical.axis.measureElement}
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
                mode === 'timeline' || splitCollapsed
                  ? vertical.axis.measureElement
                  : undefined
              }
              rangeStart={rangeStart}
              rangeEnd={rangeEnd}
              dayWidth={dayWidth}
              rowHeight={rowHeight}
              barHeight={barHeight}
              canvasWidth={canvasWidth}
              diamondSize={diamondSize}
              rangeKey={rangeKey}
              resultKey={resultKey}
              session={session}
              scheduling={scheduling}
              picker={!!picker}
              picked={active ? picker?.empty?.day : undefined}
              pressEmpty={onPressEmpty}
              pickEmpty={onPickEmpty}
              calendar={calendar}
              proposed={proposed}
              viewport={timelineViewport.node}
              horizontalViewportWidth={horizontalViewportWidth}
              offsets={horizontal.offsets}
              anchorRef={anchor.attach}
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
      if (props.grid === undefined) return null
      const { grid } = props
      const embedded = buildEmbeddedGridConfig(
        sharedVertical,
        activeRow,
        handleGridRowChange,
        gridStrip.node,
        setGridLayout,
        showTimeline,
        tableFocus,
        bulkOpen,
        followOpened,
        !!picker,
      )
      const shared = {
        label: grid.label,
        rowCount,
        resultKey,
        layoutRevision,
        getRow:
          mode === 'table'
            ? grid.getRow
            : (index: number) =>
                gridRows.has(index) ? gridRows.get(index) : grid.getRow(index),
        selection: grid.selection,
        onSelectionChange: grid.onSelectionChange,
        selectRowLabel: grid.selectRowLabel,
        onGroupToggle: grid.onGroupToggle,
        onExpandToggle: grid.onExpandToggle,
        onColumnResize: grid.onColumnResize,
        resizeLabel: grid.resizeLabel,
        emptyText: grid.emptyText,
        rowNumbers: grid.rowNumbers,
        tree: grid.tree,
        formatRowNumber: grid.formatRowNumber,
        formatCount,
        selectAllLabel: grid.selectAllLabel,
        itemCount: grid.itemCount,
        rowIds: grid.rowIds,
        rangeLabels: grid.rangeLabels,
        resizeMenu: grid.resizeMenu,
        narrowLabel: grid.narrowLabel,
        widenLabel: grid.widenLabel,
        opened,
        embedded,
      }
      if (grid.onCommit === undefined)
        return <Grid {...shared} columns={grid.columns} />
      const editing = {
        canEdit: grid.canEdit,
        onCommit: grid.onCommit,
        onSkip: grid.onSkip,
        onUndo: grid.onUndo,
        onRedo: grid.onRedo,
        pasteLabels: grid.pasteLabels,
        cellStatus: grid.cellStatus,
        pendingLabel: grid.pendingLabel,
        formatCommitError: grid.formatCommitError,
        editDiscardedText: grid.editDiscardedText,
        conflictHintText: grid.conflictHintText,
        editLabels: grid.editLabels,
      }
      if (grid.dates === undefined)
        return <Grid {...shared} {...editing} columns={grid.columns} />
      const { dates } = grid
      const { today, calendar } = props
      function scheduleConfig() {
        return { ...dates, today, calendar }
      }
      return (
        <Grid
          {...shared}
          {...editing}
          columns={grid.columns}
          dates={scheduleConfig()}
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
        canvasRef={timelineHeightRef(vertical.view.totalSize)}
      >
        {renderLaneHeaders()}
      </TimelineLaneSidebar>
    )
  }
  function renderTrailing() {
    if (!showTimeline) return null
    const rows = renderTimelineRows()
    return (
      <TimelinePane
        linkLabel={
          links ? (
            <LinkLabel
              links={links}
              session={linking.session}
              horizontal={horizontal.offsets}
              vertical={vertical.offsets}
              width={horizontalViewportWidth}
              height={visibleHeight}
              position={barCellRect}
            />
          ) : undefined
        }
        rowSurfaces={rows.map((row) => row.surface)}
        openedRef={rows.find((row) => row.marker)?.marker}
        viewportRef={timelineViewport.attach}
        viewportNode={timelineViewport.node}
        panStrip={timelineStrip.node}
        upperTrackRef={timelineWidthRef(canvasWidth)}
        lowerTrackRef={timelineWidthRef(canvasWidth)}
        bgTrackRef={timelineWidthRef(canvasWidth)}
        bodyHeightRef={timelineHeightRef(vertical.view.totalSize)}
        bodyTrackRef={timelineWidthRef(canvasWidth)}
        paneRef={pane.attach}
        todayRef={todayPositionRef(todayX ?? 0)}
        label={label}
        rowCount={rowCount}
        colCount={rowKind === 'item' ? 1 : -1}
        activeBarId={activeBarId}
        activeDescId={activeDescId}
        activeBarDescription={activeDescription}
        onKey={onTimelineKey}
        onFocus={handleTimelineFocus}
        upperTicks={
          visibleSpan && (
            <UpperTicks
              offsets={horizontal.offsets}
              width={horizontalViewportWidth}
              ticks={upperTicks}
              format={formatUpperTick}
            />
          )
        }
        lowerTicks={visibleLower.map((tick) => (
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
            {visibleLower.map((tick) => (
              <TimelineGridColumn
                key={tick.key}
                ref={tickRect(tick.x, tick.width)}
              />
            ))}
            {visibleNonWorking.map((span) => (
              <TimelineNonWorkingColumn
                key={span.key}
                ref={tickRect(span.x, span.width)}
              />
            ))}
          </>
        }
        renderLinks={dependencyIndex ? renderLinks : undefined}
        showTodayLine={todayX !== null}
      >
        {rows.map((row) => row.cells)}
        {showPicker()}
      </TimelinePane>
    )
  }
  function clearRows() {
    gridConfig?.onSelectionChange({ mode: 'some', ids: new Set() })
  }
  function renderBottomStrip() {
    const stripTotalWidth = verticalRect.width
    if (stripTotalWidth <= 0) return null
    const gridPinned = gridLayout?.pinnedWidth ?? 0
    const gridScrolling = gridLayout?.scrollingWidth ?? 0
    if (mode === 'table') {
      return (
        <TimelineStripRow widthRef={barWidthRef(stripTotalWidth)}>
          {gridPinned > 0 && (
            <TimelineStripSpacer
              widthRef={barWidthRef(Math.min(gridPinned, stripTotalWidth))}
            />
          )}
          <TimelineHorizontalStrip
            stripRef={gridStrip.attach}
            trackWidthRef={barWidthRef(Math.max(1, gridScrolling))}
            testId="grid-horizontal-strip"
          />
        </TimelineStripRow>
      )
    }
    if (mode === 'timeline') {
      return (
        <TimelineStripRow widthRef={barWidthRef(stripTotalWidth)}>
          <TimelineHorizontalStrip
            stripRef={timelineStrip.attach}
            trackWidthRef={barWidthRef(Math.max(1, canvasWidth))}
            testId="timeline-horizontal-strip"
          />
        </TimelineStripRow>
      )
    }
    return (
      <TimelineStripRow widthRef={barWidthRef(stripTotalWidth)}>
        {!splitCollapsed &&
          effectivePaneWidth > 0 &&
          (rowKind === 'item' ? (
            <TimelineStripGroup widthRef={barWidthRef(effectivePaneWidth)}>
              {gridPinned > 0 && (
                <TimelineStripSpacer
                  widthRef={barWidthRef(
                    Math.min(gridPinned, effectivePaneWidth),
                  )}
                />
              )}
              <TimelineHorizontalStrip
                stripRef={gridStrip.attach}
                trackWidthRef={barWidthRef(Math.max(1, gridScrolling))}
                testId="grid-horizontal-strip"
              />
            </TimelineStripGroup>
          ) : (
            <TimelineStripSpacer widthRef={barWidthRef(effectivePaneWidth)} />
          ))}
        <TimelineStripDivider />
        <TimelineHorizontalStrip
          stripRef={timelineStrip.attach}
          trackWidthRef={barWidthRef(Math.max(1, canvasWidth))}
          testId="timeline-horizontal-strip"
        />
      </TimelineStripRow>
    )
  }
  return (
    <TimelineFrame
      bulkProbe={bulkBar ? <BulkSpace ref={bulkProbe.attach} /> : undefined}
      scheduling={scheduling}
      scrollRef={verticalScroll.attach}
      headerProbeRef={headerProbe.attach}
      tableHeaderProbeRef={tableHeaderProbe.attach}
      rowProbeRef={rowProbe.attach}
      groupProbeRef={groupProbe.attach}
      onFollowLink={followLink}
      fill={props.fill}
      handleProbeRef={handleProbe.attach}
      diamondProbeRef={diamond.attach}
      barProbeRef={barProbe.attach}
      gapProbeRef={gapProbe.attach}
      padProbeRef={padProbe.attach}
      paneMinProbeRef={paneMinProbe.attach}
      dividerProbeRef={dividerProbe.attach}
      laneHeaderProbeRef={laneHeaderProbe.attach}
      laneSampleText={props.rowKind === 'lane' ? props.laneHeaderLabel : label}
      pane={pane}
      card={card}
      todayAction={
        showTimeline ? (
          <>
            {mode === 'split' && (
              <SplitPaneMenu
                width={effectivePaneWidth}
                min={effectiveSplitMin}
                max={effectiveSplitMax}
                defaultWidth={split.defaultWidth}
                collapsed={splitCollapsed}
                onWidthChange={split.onWidthChange}
                onCollapsedChange={setSplitCollapsed}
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
              disabled={todayX === null && props.onShowToday === undefined}
              onClick={scrollToToday}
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
      bottomStrip={renderBottomStrip()}
    >
      <SplitPane
        bulkBar={
          bulkBar && gridConfig ? (
            <BulkBar
              bar={bulkBar}
              open={bulkOpen}
              onClear={clearRows}
              onReturn={chartOnly ? pane.focus : tableFocus.focus}
            />
          ) : undefined
        }
        mode={resolveSplitMode(mode)}
        width={effectivePaneWidth}
        min={effectiveSplitMin}
        max={effectiveSplitMax}
        collapsed={splitCollapsed}
        onWidthChange={split.onWidthChange}
        onCollapsedChange={setSplitCollapsed}
        resizeLabel={split.resizeLabel}
        separatorRef={separatorRef}
        leading={renderLeading()}
        trailing={renderTrailing()}
      />
    </TimelineFrame>
  )
}
