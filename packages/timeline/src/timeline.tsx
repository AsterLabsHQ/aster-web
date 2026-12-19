import {
  Grid,
  selectedCount,
  historyKey,
  overscan,
  useObservedRef,
  useRect,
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
  Skeleton,
  SplitPane,
  SplitPaneMenu,
  TimelineBarPart,
  TimelineOldBar,
  TimelineFrame,
  TimelineLinks,
  TimelineGridColumn,
  TimelineHorizontalStrip,
  TimelineLaneHeaderRow,
  TimelineLaneSidebar,
  TimelineLowerTick,
  TimelineNonWorkingColumn,
  TimelinePane,
  TimelineRowPart,
  TimelineRowSurface,
  TimelineRowPlaceholder,
  TimelineStripDivider,
  TimelineStripGroup,
  TimelineStripRow,
  TimelineStripSpacer,
  TimelineUpperTick,
  formatCalendarDate,
  useDensity,
  usePrefersReducedMotion,
  useTimelineCard,
  useTimelineFocus,
  type CalendarDate,
  type SplitPaneMode,
  type TimelineBarTier,
  type TimelineClusterCardItem,
  type TimelineClusterCardPayload,
  type TimelineClusterOverlay,
  type TimelineItemCardPayload,
  type TimelineLaneDisclosure,
} from '@aster/ui'
import {
  memo,
  useCallback,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
} from 'react'
import {
  setBarWidth,
  setBarX,
  setLaneHeight,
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
  barContentTier,
  barSubLaneY,
  crowdedBarClusters,
  itemBarY,
  laneRowHeight,
  packIntervals,
  type CrowdedCluster,
  type MeasuredLaneMetrics,
} from './packing'
import {
  barRect,
  clipIntervalToRange,
  generateTicks,
  hitRegion,
  milestoneRect,
  nonWorkingSpans,
  todayLineX,
  totalTimelineWidth,
  visibleUpperTickRect,
  type BarGeometry,
  type HitGeometry,
  type TimelineScale,
} from './scale'
import {
  indexDependencies,
  selectDependencies,
  drawDependency,
} from './routing'
import type {
  TimelineBar,
  TimelineScheduleChange,
  TimelineLinkChange,
  TimelineDependency,
  TimelineEndpoint,
  TimelineLaneRow,
  TimelineMode,
  TimelineProps,
} from './types'

import { displayedDates, proposalDates, scheduleZones } from './schedule'
import {
  createScheduleSession,
  ScheduleItem,
  useScheduleSnapshot,
  type ScheduleSession,
} from './schedule-session'
import type { LinkBar } from './linking'
import { linkActions } from './link-actions'
import {
  useLinkSession,
  LinkLabel,
  LinkItem,
  type LinkRole,
  type LinkSession,
} from './link-session'
import { draftLine, type LinkLayout } from './link-layout'
import { SchedulePicker } from './schedule-picker'

type Preview = {
  proposed: ReturnType<typeof proposalDates>
  draft: TimelineScheduleChange | undefined
}
function shownBar(
  bar: TimelineBar,
  proposed: Preview['proposed'],
  draft: Preview['draft'],
): TimelineBar {
  const dates = displayedDates(bar.id, bar, proposed, draft)
  return dates === bar ? bar : { ...bar, start: dates.start, end: dates.end }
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

type LayoutBar = {
  readonly id: string
  readonly bar: TimelineBar
  readonly start: CalendarDate
  readonly end: CalendarDate
}

type PositionedBar = {
  readonly id: string
  readonly bar: TimelineBar
  readonly start: CalendarDate
  readonly end: CalendarDate
  readonly colIndex: number
  readonly lane: number
  readonly paint: BarGeometry
  readonly hit: HitGeometry
  readonly hitX: number
  readonly hitWidth: number
  readonly milestone: boolean
}

type MountedLaneLayout = {
  readonly revision: string | number
  readonly row: TimelineLaneRow
  readonly height: number
  readonly positioned: readonly PositionedBar[]
  readonly clustersByMember: ReadonlyMap<string, CrowdedCluster<PositionedBar>>
  readonly clustersByLead: ReadonlyMap<string, CrowdedCluster<PositionedBar>>
}

function clipBarsForLayout(
  bars: readonly TimelineBar[],
  rangeStart: CalendarDate,
  rangeEnd: CalendarDate,
): readonly LayoutBar[] {
  const result: LayoutBar[] = []
  for (const bar of bars) {
    const clipped =
      bar.milestone === true
        ? clipIntervalToRange(bar.start, bar.start, rangeStart, rangeEnd)
        : clipIntervalToRange(bar.start, bar.end, rangeStart, rangeEnd)
    if (clipped !== null) {
      result.push({
        id: bar.id,
        bar,
        start: clipped.start,
        end: clipped.end,
      })
    }
  }
  return result
}

function computeBarGeometry(
  bar: TimelineBar,
  rangeStart: CalendarDate,
  rangeEnd: CalendarDate,
  scale: TimelineScale,
): BarGeometry | null {
  if (bar.milestone === true)
    return milestoneRect(bar.start, rangeStart, rangeEnd, scale)
  return barRect(bar.start, bar.end, rangeStart, rangeEnd, scale)
}

function isRectInSpan(
  rect: HitGeometry,
  span: { readonly start: number; readonly end: number },
  active: boolean,
): boolean {
  if (active) return true
  return rect.x + rect.width >= span.start && rect.x <= span.end
}

function itemCardPayload(
  bar: TimelineBar,
  editDatesLabel?: string,
  onEditDates?: (focusVisible: boolean) => void,
): TimelineItemCardPayload {
  const { detail } = bar
  return {
    kind: 'item',
    editDatesLabel,
    onEditDates,
    title: bar.title,
    typeFieldLabel: detail.typeFieldLabel,
    typeLabel: bar.typeLabel,
    typeHue: bar.typeHue,
    nodeFieldLabel: bar.node !== undefined ? detail.nodeFieldLabel : undefined,
    nodeLabel: bar.node?.label,
    nodeHue: bar.node?.hue,
    countFieldLabel:
      bar.trailingCount !== undefined ? detail.countFieldLabel : undefined,
    countValue: bar.trailingCount !== undefined ? detail.countText : undefined,
    filterFieldLabel: bar.dimmed === true ? detail.filterFieldLabel : undefined,
    filterStateText: bar.dimmed === true ? detail.filterStateText : undefined,
    ownerLabel: detail.ownerLabel,
    ownerName: detail.owner.name,
    ownerId: detail.owner.memberId,
    ownerAgent: detail.owner.agent === true,
    estimateLabel: detail.estimateLabel,
    estimate: detail.estimate,
    scheduleLabel: detail.scheduleLabel,
    schedule: detail.schedule,
    predecessorsLabel: detail.predecessorsLabel,
    predecessors: detail.predecessors,
    successorsLabel: detail.successorsLabel,
    successors: detail.successors,
    noLinksText: detail.noLinksText,
    criticalLabel: detail.criticalLabel,
    criticalText: detail.criticalText,
    closeLabel: detail.closeLabel,
  }
}

function tickRect(x: number, width: number) {
  return (element: HTMLElement | null) => {
    if (!element) return
    setBarX(element, x)
    setBarWidth(element, width)
  }
}

function barCellRect(x: number, y: number, width: number) {
  return (element: HTMLElement | null) => {
    if (!element) return
    setBarX(element, x)
    setLaneY(element, y)
    setBarWidth(element, width)
  }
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

function barWidthRef(width: number) {
  return (element: HTMLElement | null) => {
    if (element) setBarWidth(element, width)
  }
}

function todayPositionRef(x: number) {
  return (element: HTMLElement | null) => {
    if (element) setBarX(element, x)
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

function resolveBarTier(
  paintWidth: number | undefined,
  barHeight: number,
  bar: TimelineBar,
): TimelineBarTier {
  if (paintWidth === undefined) return 'mark-only'
  return barContentTier({
    width: paintWidth,
    barHeight,
    typeLabel: bar.typeLabel,
    nodeLabel: bar.node?.label,
    hasCount: bar.trailingCount !== undefined,
  })
}

function buildClusterOverlay(
  triggerId: string,
  width: number,
  payload: TimelineClusterCardPayload,
  accessibleName: string,
): TimelineClusterOverlay {
  return {
    triggerId,
    widthRef: barWidthRef(width),
    payload,
    accessibleName,
  }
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
): GridEmbeddedConfig {
  return {
    tableFocus,
    bulkOpen,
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

function createRevealTracker() {
  let canReveal = false
  let pending = false
  let key = ''
  return {
    mark(ready: boolean, handledKey: string) {
      key = handledKey
      pending = !ready
      canReveal = ready
    },
    sync(
      showTimeline: boolean,
      ready: boolean,
      nextKey: string,
      onReveal: () => void,
    ) {
      if (!showTimeline) {
        pending = true
        canReveal = false
        key = nextKey
        return
      }
      const targetChanged = key !== nextKey
      const becameReady = !canReveal && ready
      if (targetChanged) {
        key = nextKey
        if (ready) {
          pending = false
          onReveal()
        } else {
          pending = true
        }
      } else if (becameReady && pending) {
        pending = false
        onReveal()
      }
      canReveal = ready
    },
  }
}

function renderCardOwnerAvatar(payload: TimelineItemCardPayload) {
  return payload.ownerAgent ? (
    <AgentAvatar name={payload.ownerName} size="xs" decorative />
  ) : (
    <Avatar
      memberId={payload.ownerId}
      name={payload.ownerName}
      size="xs"
      decorative
    />
  )
}

function renderLaneSkeleton() {
  return (
    <>
      <Skeleton shape="text" size="sm" />
      <Skeleton shape="text" size="xs" />
    </>
  )
}

function renderLaneAvatarSkeleton() {
  return <Skeleton shape="circle" size="md" />
}

function getRowBarsState<Row>(
  props: TimelineProps<Row>,
  index: number,
  proposed: Preview['proposed'],
): RowBarsState<LayoutBar> {
  if (index < 0 || index >= props.rowCount) return { status: 'empty' }
  if (props.rowKind === 'lane') {
    const row = props.getRow(index)
    if (row === undefined) return { status: 'unloaded' }
    const bars = clipBarsForLayout(row.bars, props.rangeStart, props.rangeEnd)
    return bars.length > 0 ? { status: 'bars', bars } : { status: 'empty' }
  }
  const row = props.getRow(index)
  if (row === undefined) return { status: 'unloaded' }
  if (row.kind === 'group') return { status: 'empty' }
  const bars = clipBarsForLayout(
    [shownBar(row.bar, proposed, undefined)],
    props.rangeStart,
    props.rangeEnd,
  )
  return bars.length > 0 ? { status: 'bars', bars } : { status: 'empty' }
}

function getRowIdentity<Row>(
  props: TimelineProps<Row>,
  index: number,
): { readonly id: string; readonly isGroup: boolean } | undefined {
  if (index < 0 || index >= props.rowCount) return undefined
  if (props.rowKind === 'lane') {
    const row = props.getRow(index)
    return row === undefined ? undefined : { id: row.id, isGroup: false }
  }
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

  // Clear obsolete bar selection and midpoint when row identity changes or becomes unavailable.
  const currentRowMeta = getRowIdentity(props, activeRow)
  if (pendingMove === null) {
    if (
      activeRow < 0 ||
      currentRowMeta === undefined ||
      currentRowMeta.isGroup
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
      currentRowMeta.id !== selectedRowId
    ) {
      setSelectedRowId(currentRowMeta.id)
      setSelectedBarId(undefined)
      setLastMidpoint(undefined)
    } else if (selectedBarId !== undefined) {
      const state = getRowBarsState(props, activeRow, proposed)
      if (
        state.status !== 'bars' ||
        !state.bars.some((entry) => entry.id === selectedBarId)
      ) {
        setSelectedBarId(undefined)
      }
    }
  }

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
      layoutRevision,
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

  const ticks = useMemo(
    () =>
      showTimeline
        ? generateTicks(
            rangeStart,
            rangeEnd,
            scale,
            today,
            calendar.isNonWorking,
          )
        : { upper: [], lower: [] },
    [showTimeline, rangeStart, rangeEnd, scale, today, calendar],
  )

  const nonWorking = useMemo(
    () =>
      showTimeline
        ? nonWorkingSpans(rangeStart, rangeEnd, scale, calendar.isNonWorking)
        : [],
    [showTimeline, rangeStart, rangeEnd, scale, calendar],
  )

  const handleProbe = useObservedRef<HTMLDivElement>()
  const handleSize = useRect(handleProbe.node)
  const handleSpace = props.scheduling?.links ? handleSize.height : 0
  const timeWidth = showTimeline
    ? totalTimelineWidth(rangeStart, rangeEnd, scale)
    : 0
  const horizontalViewportWidth = showTimeline ? viewportRect.width : 0
  const canvasWidth = showTimeline
    ? Math.max(horizontalViewportWidth, timeWidth + handleSpace)
    : 0
  const todayX = showTimeline
    ? todayLineX(today, rangeStart, rangeEnd, scale)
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

  const visibleUpper = useMemo(() => {
    if (!showTimeline || visibleSpan === null || horizontalViewportWidth <= 0)
      return []
    const items: {
      readonly tick: (typeof ticks.upper)[number]
      readonly x: number
      readonly width: number
    }[] = []
    for (const tick of ticks.upper) {
      const clamped = visibleUpperTickRect(
        tick,
        horizontal.view.offset,
        horizontalViewportWidth,
      )
      if (clamped !== null) items.push({ tick, ...clamped })
    }
    return items
  }, [
    showTimeline,
    visibleSpan,
    ticks.upper,
    horizontal.view.offset,
    horizontalViewportWidth,
  ])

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

  // Skip active bar work in table mode; resolve strictly on activeRow with clipped layout dates.
  const activeLayoutBar = useMemo(() => {
    if (!showTimeline || activeRow < 0 || activeRow >= rowCount)
      return undefined
    const state = getRowBarsState(props, activeRow, proposed)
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
    props,
    selectedBarId,
    lastMidpoint,
    proposed,
  ])

  const activeBar = activeLayoutBar?.bar

  // Pack each mounted lane ONCE using clipped layout dates and exact paint vs hit geometry.
  const getLaneRow = props.rowKind === 'lane' ? props.getRow : undefined
  const mountedLanes = useMemo(() => {
    const map = new Map<number, MountedLaneLayout>()
    if (getLaneRow === undefined || !verticalMetricsReady) return map
    const hitSpanWidth = Math.max(canvasWidth, timeWidth, 1)
    for (const item of vertical.view.items) {
      if (item.index >= rowCount) continue
      const row = getLaneRow(item.index)
      if (row === undefined) continue
      const layoutBars = clipBarsForLayout(row.bars, rangeStart, rangeEnd)
      const packed = packIntervals(layoutBars)
      const colOrder = new Map(
        sortBarsByTime(layoutBars).map((entry, idx) => [entry.id, idx + 1]),
      )
      const positioned: PositionedBar[] = []
      const bySubLane = new Map<number, PositionedBar[]>()
      for (const entry of packed.items) {
        const paint = computeBarGeometry(
          entry.item.bar,
          rangeStart,
          rangeEnd,
          scale,
        )
        if (paint === null) continue
        const hit = hitRegion(paint, hitSpanWidth)
        const positionedEntry: PositionedBar = {
          id: entry.item.bar.id,
          bar: entry.item.bar,
          start: entry.item.start,
          end: entry.item.end,
          colIndex: colOrder.get(entry.item.bar.id) ?? 1,
          lane: entry.lane,
          paint,
          hit,
          hitX: hit.x,
          hitWidth: hit.width,
          milestone: entry.item.bar.milestone === true,
        }
        positioned.push(positionedEntry)
        const list = bySubLane.get(entry.lane) ?? []
        list.push(positionedEntry)
        bySubLane.set(entry.lane, list)
      }
      const clustersByMember = new Map<string, CrowdedCluster<PositionedBar>>()
      const clustersByLead = new Map<string, CrowdedCluster<PositionedBar>>()
      for (const laneItems of bySubLane.values()) {
        const { byMemberId, byLeadId } = crowdedBarClusters(laneItems)
        for (const [id, cluster] of byMemberId)
          clustersByMember.set(id, cluster)
        for (const [id, cluster] of byLeadId) clustersByLead.set(id, cluster)
      }
      map.set(item.index, {
        revision: layoutRevision,
        row,
        height: laneRowHeight(packed.laneCount, laneMetrics),
        positioned,
        clustersByMember,
        clustersByLead,
      })
    }
    return map
  }, [
    getLaneRow,
    verticalMetricsReady,
    vertical.view.items,
    rowCount,
    rangeStart,
    rangeEnd,
    scale,
    laneMetrics,
    canvasWidth,
    timeWidth,
    layoutRevision,
  ])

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
    todayX,
    visibleSpan,
    visibleUpper,
    visibleLower,
    visibleNonWorking,
    activeBar,
    mountedLanes,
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
  scale: TimelineScale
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
  scale,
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
  const layout = { rangeStart, rangeEnd, scale, barHeight, diamondSize, row }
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
  scale,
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
      scale,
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
    todayX,
    visibleSpan,
    visibleUpper,
    visibleLower,
    visibleNonWorking,
    activeBar,
    mountedLanes,
    effectiveSplitMin,
    effectiveSplitMax,
    effectivePaneWidth,
    sharedVertical,
  } = state

  const { scheduling, calendar } = props
  const proposal = scheduling?.proposal
  const [session] = useState(createScheduleSession)
  const [picker, setPicker] = useState<{
    id: string
    result: string
    focusVisible: boolean
  }>()
  const [restoreFocus, setRestoreFocus] = useState<{ focusVisible: boolean }>()
  const focusAfterClose = useEffectEvent((focusVisible: boolean) => {
    pane.focus(focusVisible)
  })
  useLayoutEffect(() => {
    if (restoreFocus !== undefined) focusAfterClose(restoreFocus.focusVisible)
  }, [restoreFocus])
  const anchor = useObservedRef()
  const editable =
    showTimeline && !!scheduling && !proposal && activeBar?.editable === true
  if (
    picker &&
    (!editable || picker.id !== activeBar.id || picker.result !== resultKey)
  )
    setPicker(undefined)
  useLayoutEffect(() => {
    const drag = session.read().drag
    if (
      drag &&
      (!editable ||
        drag.resultKey !== resultKey ||
        drag.bar.id !== activeBar.id)
    )
      session.send({ type: 'cancel' })
  })
  function startPicker(row: number, bar: TimelineBar, focusVisible: boolean) {
    if (!scheduling || proposal || bar.editable !== true) return
    const clipped = clipBarsForLayout([bar], rangeStart, rangeEnd).at(0)
    if (!clipped) return
    card.closeWithoutRestore()
    selectBar(row, clipped, true)
    setRestoreFocus(undefined)
    setPicker({ id: bar.id, result: resultKey, focusVisible })
  }
  function detailFor(row: number, bar: TimelineBar) {
    function open(focusVisible: boolean) {
      startPicker(row, bar, focusVisible)
    }
    if (!scheduling || proposal) return itemCardPayload(bar)
    function submit(change: TimelineLinkChange, focusVisible: boolean) {
      card.closeWithoutRestore()
      setRestoreFocus({ focusVisible })
      scheduling?.links?.onChange(change)
    }
    const detail =
      bar.editable === true
        ? itemCardPayload(bar, scheduling.labels.editDatesLabel, open)
        : itemCardPayload(bar)
    return scheduling.links
      ? {
          ...detail,
          linkActions: linkActions(bar, scheduling.links, resultKey, submit),
        }
      : detail
  }
  function showPicker() {
    if (!picker || !activeBar || !anchor.node || !scheduling || !editable)
      return null
    const bar = activeBar
    const { focusVisible } = picker
    function close(restore: boolean) {
      setPicker(undefined)
      if (restore) setRestoreFocus({ focusVisible })
    }
    function reveal() {
      revealBar(activeRow, bar)
    }
    return (
      <SchedulePicker
        bar={bar}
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
      scale,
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
      scale,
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
      vertical.view.measuredIndices !== state.indices ||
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
        scale={scale}
        barHeight={barHeight}
        diamondSize={diamondSize}
        canvasWidth={canvasWidth}
      />
    )
  }
  function barDomId(row: number, barId: string) {
    return prefix + '-bar-' + String(row) + '-' + barId
  }

  function triggerDomId(row: number, barId: string) {
    return prefix + '-trigger-' + String(row) + '-' + barId
  }

  function clusterTriggerDomId(row: number, clusterId: string) {
    return prefix + '-cluster-' + String(row) + '-' + clusterId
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
    const mounted = mountedLanes.get(row)
    if (mounted !== undefined) {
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
      scale,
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

  // Reveal active bar on target change or once a newly shown timeline viewport finishes measuring.
  const [revealTracker] = useState(createRevealTracker)
  const syncReveal = useEffectEvent(() => {
    const ready =
      showTimeline && horizontalViewportWidth > 0 && verticalMetricsReady
    const nextKey =
      resultKey + '|' + String(activeRow) + '|' + (activeBar?.id ?? '')
    revealTracker.sync(showTimeline, ready, nextKey, () => {
      if (!linking.session.read() && activeRow >= 0 && activeBar !== undefined)
        revealBar(activeRow, activeBar)
    })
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

  function scrollToToday() {
    if (todayX === null || horizontalViewportWidth <= 0) return
    const maxOffset = Math.max(0, canvasWidth - horizontalViewportWidth)
    const target = Math.max(
      0,
      Math.min(maxOffset, Math.round(todayX - horizontalViewportWidth / 2)),
    )
    horizontal.axis.scrollToOffset(target, reducedMotion ? 'auto' : 'smooth')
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
    if (event.key === 'F2' && editable) {
      event.preventDefault()
      startPicker(activeRow, activeBar, true)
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
    if (action === 'open') {
      if (activeRow >= 0 && activeBar !== undefined) {
        revealBar(activeRow, activeBar)
        card.open(
          triggerDomId(activeRow, activeBar.id),
          detailFor(activeRow, activeBar),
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

  const activeBarId =
    pendingMove === null && activeRow >= 0 && activeBar !== undefined
      ? barDomId(activeRow, activeBar.id)
      : undefined

  const activeLaneRow =
    props.rowKind === 'lane' && activeRow >= 0 && activeRow < rowCount
      ? props.getRow(activeRow)
      : undefined

  const activeDescription = buildActiveDescription(activeLaneRow, activeBar)

  function buildClusterPayload(
    rowIndex: number,
    cluster: CrowdedCluster<PositionedBar>,
  ): TimelineClusterCardPayload {
    const closeLabel = cluster.members[0]?.bar.detail.closeLabel ?? ''
    const items: TimelineClusterCardItem[] = cluster.members.map((member) => ({
      id: member.bar.id,
      title: member.bar.title,
      schedule: member.bar.detail.schedule,
      type: member.bar.type,
      getDetail: () => itemCardPayload(member.bar),
      onSelect: () => {
        selectBar(
          rowIndex,
          {
            id: member.id,
            bar: member.bar,
            start: member.start,
            end: member.end,
          },
          false,
        )
        if (rowIndex >= 0 && rowIndex < rowCount) {
          const sub = barVerticalSubRange(rowIndex, member.bar.id)
          if (sub !== null)
            vertical.axis.revealItemSubRange(rowIndex, sub.start, sub.end)
          else vertical.axis.scrollToIndex(rowIndex, 'auto')
        }
        const ready =
          showTimeline && horizontalViewportWidth > 0 && verticalMetricsReady
        revealTracker.mark(
          ready,
          resultKey + '|' + String(rowIndex) + '|' + member.bar.id,
        )
        if (!showTimeline || horizontalViewportWidth <= 0) return
        const paint = computeBarGeometry(
          member.bar,
          rangeStart,
          rangeEnd,
          scale,
        )
        if (paint === null) return
        const maxOffset = Math.max(0, canvasWidth - horizontalViewportWidth)
        const rawTarget =
          paint.width >= horizontalViewportWidth
            ? paint.x
            : paint.center - horizontalViewportWidth / 2
        const target = Math.max(0, Math.min(maxOffset, Math.round(rawTarget)))
        horizontal.axis.scrollToOffset(
          target,
          reducedMotion ? 'auto' : 'smooth',
        )
      },
    }))
    return {
      kind: 'cluster',
      title: formatClusterTitle(cluster.members.length),
      closeLabel,
      items,
    }
  }

  function renderLaneHeaders() {
    if (props.rowKind !== 'lane' || !verticalMetricsReady) return null
    const { laneStatSeparator } = props
    return vertical.view.items
      .filter((item) => item.index < rowCount)
      .map((item) => {
        const layout = mountedLanes.get(item.index)
        const height = layout?.height ?? laneRowHeight(1, laneMetrics)
        function headerRef(element: HTMLElement | null) {
          if (!element) return
          setLaneY(element, item.start)
          setLaneHeight(element, height)
        }
        const avatar =
          layout === undefined ? (
            renderLaneAvatarSkeleton()
          ) : layout.row.header.agent === true ? (
            <AgentAvatar name={layout.row.header.name} size="md" decorative />
          ) : (
            <Avatar
              memberId={layout.row.header.memberId}
              name={layout.row.header.name}
              size="md"
              decorative
            />
          )
        return (
          <TimelineLaneHeaderRow
            key={item.index}
            ref={headerRef}
            index={item.index}
            active={item.index === activeRow}
            busy={layout === undefined}
            avatar={avatar}
            name={layout?.row.header.name}
            stats={layout?.row.header.stats}
            statSeparator={laneStatSeparator}
            statsSummary={layout?.row.header.statsSummary}
            skeleton={renderLaneSkeleton()}
          />
        )
      })
  }

  function renderLaneBars(rowIndex: number, layout: MountedLaneLayout) {
    if (visibleSpan === null) return <TimelineRowPlaceholder />
    const mounted = layout.positioned.filter((entry) => {
      const cluster = layout.clustersByMember.get(entry.bar.id)
      const rect: HitGeometry =
        cluster !== undefined
          ? { x: cluster.x, width: cluster.width }
          : entry.hit
      return isRectInSpan(
        rect,
        visibleSpan,
        activeRow === rowIndex && activeBar?.id === entry.bar.id,
      )
    })
    if (mounted.length === 0) return <TimelineRowPlaceholder />
    return mounted.map((entry) => {
      const { bar, lane, paint, hit, colIndex, milestone } = entry
      const isActive = activeRow === rowIndex && activeBar?.id === bar.id
      const y = barSubLaneY(lane, laneMetrics)
      const cluster = layout.clustersByMember.get(bar.id)
      const leadCluster = layout.clustersByLead.get(bar.id)
      const tier = resolveBarTier(paint.width, barHeight, bar)
      const needsInnerPaint = milestone || tier === 'mark-only'
      const cellX = needsInnerPaint ? hit.x : paint.x
      const cellWidth = needsInnerPaint ? hit.width : paint.width
      function activate() {
        selectBar(rowIndex, {
          id: entry.id,
          bar,
          start: entry.start,
          end: entry.end,
        })
      }
      return (
        <TimelineBarPart
          key={bar.id}
          ref={barCellRect(cellX, y, cellWidth)}
          paintRef={
            needsInnerPaint ? tickRect(paint.x - cellX, paint.width) : undefined
          }
          id={barDomId(rowIndex, bar.id)}
          triggerId={triggerDomId(rowIndex, bar.id)}
          colIndex={colIndex}
          accessibleName={bar.accessibleName}
          describedById={
            isActive && activeDescription !== undefined
              ? activeDescId
              : undefined
          }
          title={bar.title}
          type={bar.type}
          typeLabel={bar.typeLabel}
          typeHue={bar.typeHue}
          nodeLabel={bar.node?.label}
          nodeHue={bar.node?.hue}
          trailingCount={bar.trailingCount}
          formatCount={formatCount}
          tier={tier}
          milestone={milestone}
          dimmed={bar.dimmed === true}
          active={isActive}
          clustered={cluster !== undefined}
          clusterOverlay={
            leadCluster !== undefined
              ? buildClusterOverlay(
                  clusterTriggerDomId(rowIndex, leadCluster.id),
                  leadCluster.width,
                  buildClusterPayload(rowIndex, leadCluster),
                  formatClusterTitle(leadCluster.members.length),
                )
              : undefined
          }
          detail={cluster === undefined ? itemCardPayload(bar) : undefined}
          onActivate={activate}
        />
      )
    })
  }

  function renderItemBar(index: number, bar: TimelineBar, active: boolean) {
    function render(snapshot: ReturnType<ScheduleSession['read']>) {
      function paint(role: LinkRole) {
        return paintItemBar(index, bar, active, snapshot, role)
      }
      return scheduling?.links ? (
        <LinkItem row={index} session={linking.session} paint={paint} />
      ) : (
        paint(undefined)
      )
    }
    if (!scheduling) return paintItemBar(index, bar, active)
    return (
      <ScheduleItem
        session={active && activeBar?.id === bar.id ? session : undefined}
        viewport={timelineViewport.node}
        width={horizontalViewportWidth}
        scroll={scrollDraft}
        paint={render}
      />
    )
  }
  function paintItemBar(
    index: number,
    bar: TimelineBar,
    isActiveRow: boolean,
    snapshot?: ReturnType<ScheduleSession['read']>,
    linkRole?: LinkRole,
  ) {
    const draft = snapshot?.drag?.draft
    const barActive = isActiveRow && activeBar?.id === bar.id
    const displayed = shownBar(bar, proposed, draft)
    const paint = computeBarGeometry(displayed, rangeStart, rangeEnd, scale)
    const hit =
      paint !== null ? hitRegion(paint, Math.max(canvasWidth, 1)) : null
    const barVisible =
      hit !== null &&
      visibleSpan !== null &&
      isRectInSpan(hit, visibleSpan, barActive)
    function activateItemBar() {
      const clipped = clipBarsForLayout([displayed], rangeStart, rangeEnd).at(0)
      if (clipped !== undefined) selectBar(index, clipped)
    }
    const tier = resolveBarTier(paint?.width, barHeight, bar)
    const isMilestone = bar.milestone === true
    const needsInnerPaint = isMilestone || tier === 'mark-only'
    const cellX =
      paint !== null && hit !== null ? (needsInnerPaint ? hit.x : paint.x) : 0
    const cellWidth =
      paint !== null && hit !== null
        ? needsInnerPaint
          ? hit.width
          : paint.width
        : 1

    const old =
      draft || proposed.has(bar.id)
        ? computeBarGeometry(bar, rangeStart, rangeEnd, scale)
        : null
    const outline = old && (
      <TimelineOldBar
        milestone={isMilestone}
        ref={barCellRect(old.x, itemBarY(rowHeight, barHeight), old.width)}
      />
    )
    if (paint === null || !barVisible)
      return outline ?? <TimelineRowPlaceholder />
    const left = snapshot?.pointer?.offset ?? 0
    const right = left + horizontalViewportWidth
    const draftRight = cellX + cellWidth / 2 > (left + right) / 2
    const labelOffset = draftRight
      ? Math.min(0, right - cellX - cellWidth)
      : Math.max(0, left - cellX)
    function startLink(pointerId: number, x: number, y: number) {
      linking.press({ bar, row: index }, pointerId, x, y)
    }
    function proposalPosition() {
      return proposed.has(bar.id) ? [cellX, cellWidth].join('|') : undefined
    }
    function motionScope() {
      if (!scheduling) return undefined
      return [
        resultKey,
        bar.id,
        rangeKey,
        scale,
        rowHeight,
        barHeight,
        formatCalendarDate(bar.start),
        formatCalendarDate(bar.end),
      ].join('|')
    }
    function interactions(width: number) {
      if (!scheduling || proposal || picker || bar.editable !== true)
        return undefined
      function press(
        part: TimelineScheduleChange['part'],
        pointerId: number,
        x: number,
        y: number,
      ) {
        if (linking.session.read()) return
        session.send({
          type: 'press',
          bar,
          row: index,
          resultKey,
          part,
          pointerId,
          x,
          y,
          offset: horizontal.offsets.getSnapshot(),
        })
      }
      function cancel(id: number) {
        if (session.read().drag?.pointerId === id)
          session.send({ type: 'cancel' })
      }
      return {
        ...scheduleZones(bar, width, calendar, rangeStart, rangeEnd),
        press,
        movePointer,
        cancel,
      }
    }
    return (
      <>
        {outline}
        <TimelineBarPart
          anchorRef={barActive && scheduling ? anchor.attach : undefined}
          linkRole={linkRole}
          linkHandle={
            links && bar.editable === true && !draft ? linking : undefined
          }
          linkStart={startLink}
          linkRef={todayPositionRef(
            paint.center -
              cellX +
              (isMilestone ? diamondSize * Math.SQRT1_2 : paint.width / 2),
          )}
          schedule={interactions(paint.width)}
          proposalPosition={proposalPosition()}
          draftRight={draftRight}
          labelRef={draft ? tickRect(labelOffset, cellWidth) : undefined}
          draftAbove={
            snapshot?.pointer && snapshot.drag
              ? snapshot.pointer.y > snapshot.drag.y
              : false
          }
          motionScope={motionScope()}
          draftLabel={
            draft && scheduling
              ? scheduling.formatDraft(draft.start, draft.end)
              : undefined
          }
          ref={barCellRect(cellX, itemBarY(rowHeight, barHeight), cellWidth)}
          paintRef={
            needsInnerPaint ? tickRect(paint.x - cellX, paint.width) : undefined
          }
          id={barDomId(index, bar.id)}
          triggerId={triggerDomId(index, bar.id)}
          colIndex={1}
          accessibleName={bar.accessibleName}
          describedById={
            barActive && activeDescription !== undefined
              ? activeDescId
              : undefined
          }
          title={bar.title}
          type={bar.type}
          typeLabel={bar.typeLabel}
          typeHue={bar.typeHue}
          nodeLabel={bar.node?.label}
          nodeHue={bar.node?.hue}
          trailingCount={bar.trailingCount}
          formatCount={formatCount}
          tier={tier}
          critical={bar.critical}
          barId={bar.id}
          milestone={isMilestone}
          dimmed={bar.dimmed === true}
          active={barActive}
          detail={detailFor(index, bar)}
          onActivate={activateItemBar}
        />
      </>
    )
  }
  function renderTimelineRows() {
    if (!verticalMetricsReady) return []
    return vertical.view.items
      .filter((item) => item.index < rowCount)
      .map((item) => {
        const { index, start } = item
        const active = index === activeRow
        const lane = props.rowKind === 'lane'
        const layout = lane ? mountedLanes.get(index) : undefined
        const row = props.rowKind === 'item' ? props.getRow(index) : undefined
        if (
          props.rowKind === 'item' &&
          props.mode === 'split' &&
          !splitCollapsed
        ) {
          const gridRow = props.grid.getRow(index)
          if (gridRow?.kind !== row?.kind || gridRow?.id !== row?.id)
            throw Error('TIMELINE_GRID_MISMATCH')
        }
        const size = row?.kind ?? rowKind
        const height = lane
          ? (layout?.height ?? laneRowHeight(1, laneMetrics))
          : undefined
        const busy = !layout && !row
        function position(element: HTMLElement | null) {
          if (!element) return
          setLaneY(element, start)
          if (height !== undefined) setLaneHeight(element, height)
        }
        function measure(element: HTMLElement | null) {
          position(element)
          if (lane || mode === 'timeline' || splitCollapsed)
            vertical.axis.measureElement(element)
        }
        function content() {
          if (layout) return renderLaneBars(index, layout)
          if (row?.kind === 'item') return renderItemBar(index, row.bar, active)
          return (
            <TimelineRowPlaceholder>
              {busy ? <Skeleton shape="block" size="xs" /> : undefined}
            </TimelineRowPlaceholder>
          )
        }
        return {
          surface: (
            <TimelineRowSurface
              key={index}
              ref={position}
              index={index}
              size={size}
              active={active}
            />
          ),
          cells: (
            <TimelineRowPart
              key={index}
              ref={measure}
              index={index}
              label={row?.label ?? layout?.row.header.name}
              size={size}
              active={active}
              busy={busy}
            >
              {content()}
            </TimelineRowPart>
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
      )
      const shared = {
        label: grid.label,
        rowCount,
        resultKey,
        layoutRevision,
        getRow: grid.getRow,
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
        upperTicks={visibleUpper.map(({ tick, x, width }) => (
          <TimelineUpperTick
            key={tick.key}
            ref={tickRect(x, width)}
            label={formatUpperTick(tick)}
            divider={width > 1}
          />
        ))}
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
              disabled={todayX === null}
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
              onReturn={
                mode === 'timeline' || (mode === 'split' && splitCollapsed)
                  ? pane.focus
                  : tableFocus.focus
              }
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
      {showPicker()}
    </TimelineFrame>
  )
}
