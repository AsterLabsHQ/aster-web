import {
  GridBody,
  GridFrame,
  GridHeader,
  GridHeaderLabel,
  GridRoot,
  GridTextEditor,
  Menu,
  MenuItem,
  ResizeHandle,
  isNativeComposing,
  useDensity,
  useEditorFocus,
  useGridFocus,
  useGridMetrics,
  useHandleFocus,
} from '@aster/ui'
import {
  columnPinningFeature,
  columnSizingFeature,
  rowSelectionFeature,
  tableFeatures,
  useTable,
} from '@tanstack/react-table'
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
  useReducer,
  useState,
  type KeyboardEvent,
} from 'react'
import {
  corner,
  extendRange,
  resolveCursor,
  rowIndices,
  type Cursor,
} from './range'
import { isCommitPending } from './write'
import { useGridWrites } from './grid-writes'
import type { Bounds } from './bulk'
import {
  SelectionBar,
  PendingCheckbox,
  SelectionContext,
  useRowSelection,
} from './selection-controls'
import { isSelected, type GridSelection } from './row-selection'
import { useRangeSelection } from './range-selection'
import { Picker } from './picker'
import { Editing } from './content'
import { useMountedRows } from './mounted-rows'
import {
  cellId,
  MountedRow,
  renderCells,
  sameSurface,
  spacer,
  useRowActions,
  type Track,
} from './grid-row'
import {
  assertEditLabels,
  canStartEditing,
  cellKey,
  diffCommitErrors,
  idleEditSession,
  isCellEditable,
  isPrintableEditKey,
  isImeKeyEvent,
  reduceEditSession,
  type EditEvent,
  type EditSession,
  type EditTransition,
  type GridEditSnapshot,
} from './editing'
import {
  setGridHeight,
  setGridX,
  setPinnedStart,
  setRowY,
  setSpacerWidth,
} from './geometry'
import {
  createOpenedTracker,
  navigate,
  overscan,
  windowRange,
  type Cell,
} from './navigation'
import type {
  DisplayRow,
  GridCommit,
  GridCellStatus,
  GridColumn,
  GridProps,
} from './types'
import { useObservedRef, useRect, useWindow } from './window'

const features = tableFeatures({
  columnSizingFeature,
  columnPinningFeature,
  rowSelectionFeature,
})
const reserve = 96

type Preview = { id: string; width: number }
type FocusRequest = Extract<
  EditTransition['effects'][number],
  { kind: 'focus-editor' | 'focus-table' }
>

type TrackedCommit<Row> = {
  readonly row: Row
  readonly rowId: string
  readonly columnId: string
  readonly header: string
}

function columnLayout<Row>(
  columns: readonly GridColumn<Row>[],
  preview: Preview | undefined,
) {
  const titles = columns.filter((c) => c.rowHeader)
  const title = titles.at(0)
  if (!title || titles.length !== 1) throw Error('GRID_ROW_HEADER')
  const start = [
    title.id,
    ...columns
      .filter((c) => !c.rowHeader && c.pinned === 'start')
      .map((c) => c.id),
  ]
  const byId = new Map(columns.map((c) => [c.id, c]))
  const definitions = columns.map((c) => ({
    id: c.id,
    header: c.header,
    size: preview?.id === c.id ? preview.width : c.width,
    minSize: c.minWidth,
    maxSize: c.maxWidth,
  }))
  return { byId, definitions, columnPinning: { start, end: [] } }
}

function need<T>(value: T | undefined): T {
  if (value === undefined) throw Error('GRID_COLUMN')
  return value
}

function usePickerBoundary(
  inset: number,
  width: number,
  headerHeight: number,
  dataHeight: number,
) {
  const [boundary, setBoundary] = useState<HTMLDivElement | null>(null)
  const attachBoundary = useCallback(
    (element: HTMLDivElement | null) => {
      if (element) {
        setPinnedStart(element, inset)
        setSpacerWidth(element, width - inset)
        setRowY(element, headerHeight)
        setGridHeight(element, dataHeight)
      }
      setBoundary(element)
    },
    [inset, width, headerHeight, dataHeight],
  )

  return { boundary, attachBoundary }
}

function isEditingSession(session: EditSession): boolean {
  return session.status === 'editing'
}

function isInvalidEditing(session: EditSession): boolean {
  return session.status === 'editing' && session.error !== undefined
}

function rowReactKey<Row>(
  display: DisplayRow<Row> | undefined,
  index: number,
): string {
  if (display?.kind === 'item') return 'item-' + display.id
  if (display?.kind === 'group') return 'group-' + display.id
  return 'unloaded-' + String(index)
}

type NavigationState = {
  cursor: Cursor
  announcement: string
  sequence: number
}
type NavigationAction =
  { kind: 'cursor'; cursor: Cursor } | { kind: 'announce'; message: string }

function navigateGrid(
  state: NavigationState,
  action: NavigationAction,
): NavigationState {
  if (action.kind === 'announce')
    return state.announcement === '' && action.message === ''
      ? state
      : { ...state, announcement: action.message, sequence: state.sequence + 1 }
  return { ...state, cursor: action.cursor }
}

type SurfaceProps<Row, P = GridProps<Row>> =
  P extends GridProps<Row>
    ? Omit<P, 'selection' | 'onSelectionChange' | 'bulkBar'> & {
        aboveBulk: boolean
        hasBulk: boolean
        commands: ReturnType<typeof useRowSelection<Row>>['commands']
      }
    : never
function useGrid<Row>(props: SurfaceProps<Row>) {
  const { columns, getRow, rowCount, embedded } = props
  const isEmbedded = embedded !== undefined
  const [{ cursor, announcement, sequence }, dispatchNavigation] = useReducer(
    navigateGrid,
    { cursor: { row: 0, column: 0 }, announcement: '', sequence: 0 },
  )
  const [preview, setPreview] = useState<Preview>()
  const [editingState, setEditingState] = useState<{
    session: EditSession
    resultKey: string | undefined
    layoutRevision: string | number | undefined
    disruption?: EditTransition
  }>({
    session: idleEditSession,
    resultKey: props.resultKey,
    layoutRevision: props.layoutRevision,
  })
  const editSession = editingState.session
  const ownFocus = useGridFocus()
  const root = embedded?.tableFocus ?? ownFocus
  useImperativeHandle<HTMLElement | null, HTMLElement | null>(
    props.focusRef,
    () => root.node,
    [root.node],
  )
  const bulkProbe = useObservedRef<HTMLDivElement>()
  const bulkHeight = useRect(bulkProbe.node).height
  const handle = useHandleFocus()
  const editorFocus = useEditorFocus()
  const density = useDensity()
  const prefix = useId()
  const columnCount = columns.length + 1
  const rawRow = isEmbedded ? embedded.activeRow : cursor.row
  const activeRow =
    editSession.status === 'editing'
      ? editSession.rowIndex
      : rowCount <= 0
        ? -1
        : Math.min(rawRow, rowCount - 1)
  const metrics = useGridMetrics()
  const viewport = useRect(root.node)
  const headerSize = useRect(metrics.headerNode)
  const sample = useRect(metrics.sampleNode)
  const estimate = sample.height
  const visibleHeight =
    !isEmbedded &&
    (!props.hasBulk || bulkHeight > 0) &&
    estimate > 0 &&
    headerSize.height > 0
      ? viewport.height - headerSize.height
      : 0
  const vertical = useWindow(
    isEmbedded ? null : root.node,
    isEmbedded ? 0 : rowCount,
    isEmbedded ? -1 : activeRow,
    () => estimate,
    overscan,
    visibleHeight,
    false,
    [density, estimate, headerSize.height].join(','),
    undefined,
    undefined,
    props.hasBulk ? bulkHeight : 0,
  )
  const view = isEmbedded ? embedded.sharedVertical.view : vertical.view
  const axis = isEmbedded ? embedded.sharedVertical : vertical.axis
  const mounted = useMountedRows(
    view.items,
    rowCount,
    getRow,
    props.resultKey,
    props.layoutRevision,
    activeRow,
  )
  const current = mounted.get(activeRow)
  const { start, end } =
    view.range === null
      ? { start: 0, end: 0 }
      : windowRange(view.range, rowCount)
  const report = useEffectEvent((from: number, to: number) => {
    if (!props.embedded) props.onRangeChange(from, to)
  })
  const anchor = useEffectEvent(() => {
    if (activeRow >= 0) axis.scrollToIndex(activeRow)
  })
  useLayoutEffect(() => {
    if (!isEmbedded && visibleHeight > 0) anchor()
  }, [isEmbedded, estimate, visibleHeight])
  const fits = visibleHeight > 0 && view.totalSize <= visibleHeight
  const ready =
    !isEmbedded &&
    view.count === rowCount &&
    (rowCount === 0 ||
      (view.range !== null && (!fits || view.range.startIndex === 0)))
  useEffect(() => {
    if (ready) report(start, end)
  }, [start, end, ready, props.resultKey])

  const layout = useMemo(
    () => columnLayout(columns, preview),
    [columns, preview],
  )
  const data = useMemo(
    () =>
      view.items
        .filter((v) => v.index < rowCount)
        .map((v) => ({ position: v, display: mounted.get(v.index) })),
    [view.items, mounted, rowCount],
  )
  const table = useTable(
    {
      features,
      columns: layout.definitions,
      data,
      state: { columnPinning: layout.columnPinning },
    },
    (state) => ({ columnPinning: state.columnPinning }),
  )
  const selectionWidth = Math.max(40, sample.width + 2)
  const frozen = table.getStartLeafColumns().map((c) => ({
    definition: need(layout.byId.get(c.id)),
    width: c.getSize(),
  }))
  const minimum = frozen.reduce(
    (sum, c) => sum + c.definition.minWidth,
    selectionWidth,
  )
  const room = frozen.length < columns.length ? reserve : 0
  const minWidth = minimum + room + 2
  const budget = Math.max(0, viewport.width - minimum - room)
  const pinned = frozen.reduce<Track<Row>[]>((result, c) => {
    const offset = result.reduce((sum, t) => sum + t.width, selectionWidth)
    const used = result.reduce(
      (sum, t) => sum + t.width - t.definition.minWidth,
      0,
    )
    const width = Math.min(
      c.width,
      c.definition.minWidth + Math.max(0, budget - used),
    )
    return [...result, { definition: c.definition, width, offset }]
  }, [])
  const scrolling = table.getCenterLeafColumns().map((c) => ({
    definition: need(layout.byId.get(c.id)),
    width: c.getSize(),
    offset: undefined,
  }))
  const tracks = [...pinned, ...scrolling]
  const [menuColumn, setMenuColumn] = useState<string>()
  const menuIndex =
    menuColumn === undefined
      ? -1
      : tracks.findIndex((track) => track.definition.id === menuColumn)
  if (menuColumn !== undefined && menuIndex < 0) setMenuColumn(undefined)
  const activeColumn =
    editSession.status === 'editing'
      ? editSession.columnIndex
      : current?.kind === 'group'
        ? 0
        : menuIndex >= 0
          ? menuIndex + 1
          : Math.min(cursor.column, columns.length)
  const firstScrolling = pinned.length + 1
  const pinnedWidth = pinned.reduce((sum, c) => sum + c.width, selectionWidth)
  const scrollingWidth = scrolling.reduce((sum, c) => sum + c.width, 0)
  const width = pinnedWidth + scrollingWidth
  const reportHorizontalLayout = useEffectEvent(
    (next: {
      readonly pinnedWidth: number
      readonly scrollingWidth: number
      readonly minWidth: number
    }) => {
      props.embedded?.onHorizontalLayout(next)
    },
  )
  useLayoutEffect(() => {
    if (!isEmbedded || sample.width <= 0) return
    reportHorizontalLayout({ pinnedWidth, scrollingWidth, minWidth })
  }, [isEmbedded, sample.width, pinnedWidth, scrollingWidth, minWidth])
  function applyGridX(offset: number) {
    if (root.node) setGridX(root.node, -offset)
  }
  useLayoutEffect(() => {
    if (isEmbedded && root.node) setGridX(root.node, 0)
  }, [isEmbedded, root.node])
  const horizontal = useWindow(
    isEmbedded ? embedded.horizontalStrip : root.node,
    scrolling.length,
    activeColumn - firstScrolling,
    (index) => need(scrolling.at(index)).width,
    2,
    Math.max(0, viewport.width - pinnedWidth),
    true,
    scrolling.map((c) => c.width).join(','),
    isEmbedded ? applyGridX : undefined,
  )
  const tree =
    props.tree === true ||
    data.some(
      ({ display }) =>
        display?.kind === 'item' && (display.expandable || display.depth > 0),
    )

  return {
    cursor,
    menuColumn,
    setMenuColumn,
    activeColumn,
    activeRow,
    columnCount,
    view,
    offsets: embedded?.sharedVertical.offsets ?? vertical.offsets,
    axis,
    table,
    tree,
    root,
    handle,
    editorFocus,
    editSession,
    editingState,
    setEditingState,
    prefix,
    viewport,
    headerSize,
    visibleHeight,
    pinnedWidth,
    selectionWidth,
    pinned,
    metrics,
    bulkProbe,
    minWidth,
    scrolling,
    firstScrolling,
    width,
    horizontal,
    dispatchNavigation,
    announcement,
    sequence,
    setPreview,
    current,
    mounted,
    tracks,
    data,
  }
}

export function Grid<Row>(props: GridProps<Row>) {
  const { commands, context, busy } = useRowSelection(props)
  function surface(): SurfaceProps<Row> {
    const {
      selection: _selection,
      onSelectionChange: _change,
      bulkBar,
      ...rest
    } = props
    return {
      ...rest,
      aboveBulk: !!(props.onCommit && bulkBar && context.checked !== false),
      hasBulk: bulkBar !== undefined && !props.embedded,
      commands,
    }
  }
  return (
    <SelectionContext.Provider value={context}>
      <PendingCheckbox.Provider value={busy}>
        <Surface<Row> value={surface()} />
      </PendingCheckbox.Provider>
    </SelectionContext.Provider>
  )
}

// A selection update reaches the header and mounted rows through their subscriptions.
const Surface = memo(GridSurface, (prev, next) =>
  sameSurface(prev.value, next.value),
) as typeof GridSurface

function GridSurface<Row>({ value: props }: { value: SurfaceProps<Row> }) {
  const { rowCount, commands, onColumnResize, onGroupToggle, onExpandToggle } =
    props
  const {
    cursor,
    menuColumn,
    setMenuColumn,
    activeColumn,
    activeRow,
    columnCount,
    view,
    offsets,
    axis,
    table,
    tree,
    root,
    handle,
    editorFocus,
    editSession,
    editingState,
    setEditingState,
    prefix,
    viewport,
    headerSize,
    visibleHeight,
    pinnedWidth,
    selectionWidth,
    pinned,
    metrics,
    bulkProbe,
    minWidth,
    scrolling,
    firstScrolling,
    width,
    horizontal,
    dispatchNavigation,
    announcement,
    sequence,
    setPreview,
    current,
    mounted,
    tracks,
    data,
  } = useGrid(props)
  assertEditLabels(props)
  const embeddedConfig = props.embedded
  const embedded = embeddedConfig !== undefined

  function setAnnouncement(message: string) {
    dispatchNavigation({ kind: 'announce', message })
  }
  const [focusRequest, setFocusRequest] = useState<FocusRequest | null>(null)
  const [pendingClick, setPendingClick] = useState<Cell | null>(null)
  const recentCommitsRef = useRef(new Map<string, TrackedCommit<Row>>())
  const announcedErrorsRef = useRef(new Map<string, string>())
  const { resultKey, layoutRevision } = props

  function getRow(index: number) {
    return mounted.has(index) ? mounted.get(index) : props.getRow(index)
  }
  const editSnapshot: GridEditSnapshot<Row> = {
    dates: props.dates,
    enabled: props.onCommit !== undefined,
    rowCount,
    columnCount,
    columns: tracks.map((t) => t.definition),
    getRow,
    loadedRowIndices:
      editingState.layoutRevision === layoutRevision
        ? data.map(({ position }) => position.index)
        : rowIndices(rowCount),
    canEdit: props.canEdit,
    cellStatus: props.cellStatus,
  }

  const source = {
    columns: editSnapshot.columns,
    getRow,
    rowCount,
    resultKey,
  }
  const anchor = { row: activeRow, column: activeColumn }
  const {
    selection: rangeSelection,
    collapse: collapseRange,
    key: extendByKey,
    press: pressCell,
    move: onRangeMove,
    end: endDrag,
    beginFill,
    current: currentRange,
    change: changeRange,
    copy,
    interrupt: interruptDrag,
    suppressed: suppressClick,
  } = useRangeSelection(
    source,
    anchor,
    cursor.identity,
    props.rangeLabels,
    {
      table: root.node,
      header: headerSize.height,
      height: embeddedConfig?.sharedVertical.visibleHeight ?? visibleHeight,
      width: viewport.width,
      pinnedWidth,
      selectionWidth,
      pinned,
      vertical: { view, axis, offsets },
      horizontal,
    },
    revealCell,
    setAnnouncement,
  )

  if (cursor.identity && editSession.status === 'idle') {
    const resolved = resolveCursor(
      source,
      { ...anchor, identity: cursor.identity },
      embedded,
    )
    if (
      !resolved ||
      resolved.row !== activeRow ||
      resolved.column !== activeColumn
    )
      dispatchNavigation({ kind: 'cursor', cursor: resolved ?? anchor })
  }
  function bindAnchor() {
    if (!cursor.identity)
      dispatchNavigation({
        kind: 'cursor',
        cursor: { ...anchor, identity: corner(source, anchor) },
      })
  }
  function updateCursor(row: number, column: number) {
    collapseRange()
    const identity = corner(source, { row, column })
    if (embeddedConfig) {
      dispatchNavigation({
        kind: 'cursor',
        cursor: { row: 0, column, identity },
      })
      embeddedConfig.onActiveRowChange(row)
    } else {
      dispatchNavigation({ kind: 'cursor', cursor: { row, column, identity } })
    }
  }

  function revealCell(row: number, column: number) {
    if (row >= 0) axis.scrollToIndex(row)
    else axis.scrollToOffset(0)
    if (column >= firstScrolling)
      horizontal.axis.scrollToIndex(column - firstScrolling)
    else horizontal.axis.scrollToOffset(0)
  }

  function selectBounds({ top, bottom, left, right }: Bounds) {
    updateCursor(top, left)
    changeRange(
      extendRange(
        source,
        { row: top, column: left },
        { row: bottom, column: right },
      ),
    )
    revealCell(top, left)
  }

  function commit(batch: GridCommit, indices: Iterable<number>) {
    if (!props.onCommit) return
    const rows = new Map<string, Row>()
    for (const index of indices) {
      const item = props.getRow(index)
      if (item?.kind === 'item') rows.set(item.id, item.row)
    }
    const headers = new Map(source.columns.map((c) => [c.id, c.header]))
    for (const { rowId, columnId } of batch.cells) {
      const row = rows.get(rowId),
        header = headers.get(columnId)
      if (row !== undefined && header !== undefined)
        recentCommitsRef.current.set(cellKey(rowId, columnId), {
          row,
          rowId,
          columnId,
          header,
        })
    }
    const result = props.onCommit(batch)
    if (result !== undefined) void result.catch(() => undefined)
  }
  const {
    key: writeKey,
    cancel: cancelPaste,
    fill,
    dismiss,
    resolving,
  } = useGridWrites(
    props,
    root,
    editSnapshot,
    source,
    anchor,
    currentRange,
    copy,
    selectBounds,
    commit,
  )
  function onRangeEnd(event: React.PointerEvent) {
    const gesture = endDrag(event)
    if (gesture) fill(gesture.range, gesture.extended)
  }
  function onFill(event: React.PointerEvent) {
    bindAnchor()
    root.focus(false)
    if (event.isTrusted) root.capture(event.pointerId)
    beginFill(event)
  }

  function applyTransition(transition: EditTransition) {
    setEditingState({ session: transition.state, resultKey, layoutRevision })
    for (const effect of transition.effects) {
      switch (effect.kind) {
        case 'move-active':
          updateCursor(effect.rowIndex, effect.columnIndex)
          break
        case 'reveal':
          revealCell(effect.rowIndex, effect.columnIndex)
          break
        case 'focus-editor':
          if (editSession.status === 'idle') setAnnouncement('')
          setFocusRequest(effect)
          break
        case 'focus-table':
          setFocusRequest(effect)
          break
        case 'commit':
          setAnnouncement('')
          commit(
            { origin: 'edit', cells: [effect.commit] },
            editSession.status === 'editing' ? [editSession.rowIndex] : [],
          )
          break
        case 'skip':
          props.onSkip?.({
            origin: 'edit',
            cells: [effect.skipped],
            outside: 0,
            unreadable: false,
          })
          break
        case 'announce-discarded':
          if (props.editDiscardedText !== undefined)
            setAnnouncement(props.editDiscardedText(effect.header))
          break
      }
    }
  }

  function dispatchEdit(event: EditEvent) {
    const transition = reduceEditSession(editSession, event, editSnapshot)
    if (transition.state.status === 'editing') {
      cancelPaste()
      interruptDrag()
      collapseRange()
    }
    if (transition.state !== editSession || transition.effects.length > 0)
      applyTransition(transition)
  }

  const runFocus = useEffectEvent((request: FocusRequest) => {
    if (request.kind === 'focus-editor') editorFocus.focus(request.selectAll)
    else root.focus(request.origin === 'keyboard')
  })

  useLayoutEffect(() => {
    if (focusRequest === null) return
    runFocus(focusRequest)
  }, [focusRequest])

  const replaced = resultKey !== editingState.resultKey
  if (editSession.status === 'editing' || replaced) {
    const transition = reduceEditSession(
      editSession,
      replaced ? { type: 'result-change' } : { type: 'sync' },
      editSnapshot,
    )
    if (
      replaced ||
      editingState.layoutRevision !== layoutRevision ||
      transition.state !== editSession
    ) {
      setEditingState({
        session: transition.state,
        resultKey,
        layoutRevision,
        disruption: transition,
      })
    }
  }

  useLayoutEffect(() => {
    dispatchNavigation({ kind: 'announce', message: '' })
    recentCommitsRef.current.clear()
    announcedErrorsRef.current.clear()
  }, [resultKey, dispatchNavigation])

  const followDisruption = useEffectEvent((transition: EditTransition) => {
    for (const effect of transition.effects) {
      if (effect.kind === 'move-active') {
        updateCursor(effect.rowIndex, effect.columnIndex)
        if (transition.state.status === 'editing' && transition.state.focused)
          editorFocus.focus()
      }
      if (effect.kind === 'focus-table') runFocus(effect)
      if (effect.kind === 'announce-discarded' && props.editDiscardedText)
        setAnnouncement(props.editDiscardedText(effect.header))
    }
  })
  const { disruption } = editingState
  useLayoutEffect(() => {
    if (disruption) followDisruption(disruption)
  }, [disruption])

  const checkCommitErrors = useEffectEvent(() => {
    if (props.onCommit === undefined) {
      recentCommitsRef.current.clear()
      if (announcedErrorsRef.current.size > 0)
        announcedErrorsRef.current.clear()
      return
    }
    const candidates: {
      readonly row: Row
      readonly rowId: string
      readonly columnId: string
      readonly header: string
      readonly status: GridCellStatus
    }[] = []
    for (const { display } of data) {
      if (display?.kind !== 'item') continue
      for (const track of tracks) {
        const status = props.cellStatus(display.id, track.definition.id)
        if (typeof status === 'object') {
          candidates.push({
            row: display.row,
            rowId: display.id,
            columnId: track.definition.id,
            header: track.definition.header,
            status,
          })
        }
      }
    }
    for (const [key, tracked] of recentCommitsRef.current) {
      const status = props.cellStatus(tracked.rowId, tracked.columnId)
      if (status === undefined) {
        recentCommitsRef.current.delete(key)
        continue
      }
      if (typeof status === 'object') {
        candidates.push({
          row: tracked.row,
          rowId: tracked.rowId,
          columnId: tracked.columnId,
          header: tracked.header,
          status,
        })
      }
    }
    const { next, fresh } = diffCommitErrors(
      announcedErrorsRef.current,
      candidates,
    )
    announcedErrorsRef.current.clear()
    for (const [key, message] of next)
      announcedErrorsRef.current.set(key, message)
    if (fresh.length > 0)
      setAnnouncement(fresh.map(props.formatCommitError).join(' '))
  })

  useEffect(() => {
    checkCommitErrors()
  })

  function revealActive(row: number) {
    if (row >= 0) axis.scrollToIndex(row, 'auto')
    else axis.scrollToOffset(0)
    if (activeColumn >= firstScrolling)
      horizontal.axis.scrollToIndex(activeColumn - firstScrolling, 'auto')
  }

  function onTableFocus() {
    if (editSession.status === 'editing') {
      dispatchEdit({ type: 'reenter-grid' })
      return
    }
    revealActive(activeRow)
  }

  const [ownFollow] = useState(createOpenedTracker)
  const followOpened = embeddedConfig?.followOpened ?? ownFollow
  const editingSchedule = embeddedConfig?.editingSchedule === true
  const { opened } = props
  const height = embeddedConfig?.sharedVertical.visibleHeight ?? visibleHeight
  const follow = useEffectEvent(() => {
    const blocked =
      editingSchedule ||
      editSession.status === 'editing' ||
      height <= 0 ||
      view.count !== rowCount
    if (
      !followOpened(opened?.id, blocked) ||
      !opened ||
      opened.index === activeRow
    )
      return
    interruptDrag()
    updateCursor(opened.index, activeColumn)
    revealActive(opened.index)
  })
  useLayoutEffect(() => {
    follow()
  }, [
    opened?.id,
    editSession.status,
    editingSchedule,
    height,
    view.count,
    rowCount,
  ])

  function handleInvalidGridPointerDown() {
    dispatchEdit({ type: 'reenter-grid' })
  }

  function handleSurfacePointerDown() {
    // Focus after the cell's pointer handler has published the new cursor.
    if (editSession.status === 'idle')
      setFocusRequest({ kind: 'focus-table', origin: 'pointer' })
    else {
      dispatchEdit({
        type: 'pointer-down-cell',
        rowIndex: -1,
        columnIndex: 0,
      })
    }
  }

  function project(selection: GridSelection) {
    table.setRowSelection(
      Object.fromEntries(
        data.flatMap(({ display }) =>
          display?.kind === 'item' && isSelected(selection, display.id)
            ? [[display.id, true]]
            : [],
        ),
      ),
    )
  }

  function move(row: number, column: number) {
    interruptDrag()
    if (row >= 0 && props.getRow(row)?.kind === 'group') column = 0
    updateCursor(row, column)
    revealCell(row, column)
  }

  const [resizing, setResizing] = useState(false)
  const activeWidth = tracks.at(activeColumn - 1)?.width
  useLayoutEffect(() => {
    if (resizing && activeColumn >= firstScrolling)
      horizontal.axis.scrollToIndex(activeColumn - firstScrolling, 'end')
  }, [resizing, activeWidth, activeColumn, firstScrolling, horizontal.axis])

  function onKey(event: KeyboardEvent<HTMLElement>) {
    if (event.target !== event.currentTarget) return
    if (
      editSession.status === 'editing' ||
      isImeKeyEvent(event, isNativeComposing(event))
    )
      return
    if (
      (event.ctrlKey || event.metaKey) &&
      !event.altKey &&
      !event.shiftKey &&
      event.key.toLowerCase() === 'a'
    ) {
      event.preventDefault()
      commands.all()
      return
    }
    if (
      activeRow < 0 &&
      activeColumn === 0 &&
      (event.key === ' ' || event.key === 'Enter')
    ) {
      event.preventDefault()
      commands.toggle()
      return
    }
    if (event.key === 'Escape') commands.cancel()
    if (writeKey(event)) {
      event.preventDefault()
      return
    }
    const column =
      activeColumn === 0 ? undefined : tracks.at(activeColumn - 1)?.definition
    const expansion =
      column?.rowHeader === true &&
      current?.kind === 'item' &&
      current.expandable
        ? current.expanded
        : undefined
    const page =
      view.range === null ? 1 : view.range.endIndex - view.range.startIndex + 1
    if (event.key === 'Escape') {
      interruptDrag()
      if (collapseRange()) revealCell(activeRow, activeColumn)
      return
    }
    if (
      event.shiftKey &&
      corner(source, anchor) &&
      [
        'ArrowUp',
        'ArrowDown',
        'ArrowLeft',
        'ArrowRight',
        'PageUp',
        'PageDown',
        'Home',
        'End',
      ].includes(event.key)
    ) {
      event.preventDefault()
      interruptDrag()
      bindAnchor()
      extendByKey(event.key, event.ctrlKey || event.metaKey, page)
      return
    }
    const action = navigate(
      event,
      { row: activeRow, column: activeColumn },
      rowCount,
      columnCount,
      page,
      expansion,
    )
    if (action === undefined) {
      const input = event
      if (
        isPrintableEditKey(input) &&
        column?.edit?.kind !== 'dateRange' &&
        canStartEditing(editSnapshot, activeRow, activeColumn)
      ) {
        event.preventDefault()
        dispatchEdit({
          type: 'printable-key',
          rowIndex: activeRow,
          columnIndex: activeColumn,
          input,
        })
      }
      return
    }
    interruptDrag()
    if (action === 'edit') {
      if (canStartEditing(editSnapshot, activeRow, activeColumn)) {
        event.preventDefault()
        dispatchEdit({
          type: 'f2-key',
          rowIndex: activeRow,
          columnIndex: activeColumn,
        })
      }
      return
    }
    event.preventDefault()
    if (typeof action === 'object') {
      move(action.row, action.column)
      return
    }
    switch (action) {
      case 'toggle':
      case 'select':
        commands.key(activeRow, currentRange(), action === 'select')
        break
      case 'resize':
        if (activeColumn >= firstScrolling)
          horizontal.axis.scrollToIndex(activeColumn - firstScrolling, 'end')
        setResizing(true)
        handle.focus()
        break
      case 'expand':
      case 'activate':
        if (collapseRange()) revealCell(activeRow, activeColumn)
        if (activeRow < 0 && activeColumn > 0) {
          move(activeRow, activeColumn)
          if (column?.onSort && !event.shiftKey) column.onSort()
          else setMenuColumn(column?.id)
        } else if (current?.kind === 'group') onGroupToggle(current.id)
        else if (current?.kind === 'item') {
          if (
            action === 'activate' &&
            column?.rowHeader !== true &&
            canStartEditing(editSnapshot, activeRow, activeColumn)
          ) {
            dispatchEdit({
              type: 'enter-key',
              rowIndex: activeRow,
              columnIndex: activeColumn,
            })
            break
          }
          const cell = column?.cell(current.row)
          if (action === 'activate' && cell?.kind === 'link') cell.onOpen()
          else if (expansion !== undefined) onExpandToggle(current.id)
        }
        break
    }
  }

  function handleEditorChange(next: string, composing: boolean) {
    dispatchEdit({ type: 'change', value: next, composing })
  }

  function handleEditorKey(
    event: KeyboardEvent<HTMLElement>,
    composing: boolean,
  ) {
    if (editSession.status !== 'editing') return
    revealCell(editSession.rowIndex, editSession.columnIndex)
    if (isImeKeyEvent(event, composing)) {
      if (event.key === 'Tab') event.preventDefault()
      return
    }
    if (event.key === 'Tab') {
      event.preventDefault()
      dispatchEdit({ type: 'tab', shiftKey: event.shiftKey })
    } else if (event.key === 'Enter' || event.key === 'Escape') {
      event.preventDefault()
      dispatchEdit({
        type: event.key === 'Enter' ? 'enter' : 'escape',
        input: event,
        composing,
      })
    }
  }

  function handleEditorFocus() {
    dispatchEdit({ type: 'focus-editor' })
  }

  function handleEditorBlur() {
    dispatchEdit({ type: 'pointer-down-outside' })
  }

  const editing = isEditingSession(editSession)
  const editingInvalid = isInvalidEditing(editSession)
  const picking =
    editSession.status === 'editing' && editSession.kind !== 'text'
  const { boundary, attachBoundary } = usePickerBoundary(
    activeColumn >= firstScrolling ? pinnedWidth : 0,
    viewport.width,
    headerSize.height,
    embeddedConfig?.sharedVertical.visibleHeight ?? visibleHeight,
  )

  // The retained cell can still be mounted beyond the visible (pre-overscan) range.
  function pickerHidden(row: number, column: number) {
    const rows = view.range
    if (!rows || row < rows.startIndex || row > rows.endIndex) return true
    if (column < firstScrolling) return false
    const columns = horizontal.view.range
    const index = column - firstScrolling
    return !columns || index < columns.startIndex || index > columns.endIndex
  }

  function header({ definition: c, width }: Track<Row>, column: number) {
    function commit(next: number) {
      onColumnResize(c.id, next)
    }
    function resize(next: number | undefined) {
      setPreview(next === undefined ? undefined : { id: c.id, width: next })
    }
    function exitResize() {
      setResizing(false)
      root.focus()
    }
    function narrow() {
      commit(Math.max(c.minWidth, width - 8))
    }
    function widen() {
      commit(Math.min(c.maxWidth, width + 8))
    }
    const menu = props.resizeMenu(c.header)
    return (
      <>
        <GridHeaderLabel
          sort={c.sort}
          onSort={c.onSort}
          disabled={editingInvalid}
          align={c.align}
        >
          {c.header}
        </GridHeaderLabel>
        <Menu
          inGrid
          gridRef={root.ref}
          open={menuColumn === c.id}
          onOpenChange={(open) => {
            if (open || menuColumn === c.id) {
              updateCursor(-1, column)
              setMenuColumn(open ? c.id : undefined)
            }
          }}
          label={menu}
          trigger={menu}
        >
          <MenuItem disabled={width <= c.minWidth} onSelect={narrow}>
            {props.narrowLabel}
          </MenuItem>
          <MenuItem disabled={width >= c.maxWidth} onSelect={widen}>
            {props.widenLabel}
          </MenuItem>
        </Menu>
        <ResizeHandle
          ref={column === Math.max(1, activeColumn) ? handle.attach : null}
          width={width}
          min={c.minWidth}
          max={c.maxWidth}
          label={props.resizeLabel(c.header)}
          onPreview={resize}
          onCommit={commit}
          onExit={exitResize}
        />
      </>
    )
  }

  const { read: actions } = useRowActions({
    editing,
    editingInvalid,
    edit: dispatchEdit,
    focus: root.focus,
    onExpandToggle,
    onGroupToggle,
    click: commands.click,
    toggle: commands.toggle,
    setPendingClick,
    pendingClick,
    updateCursor,
    revealCell,
    focusTable: () => {
      setFocusRequest({ kind: 'focus-table', origin: 'pointer' })
    },
    pressCell,
    suppressClick,
    bindAnchor,
    onFill,
  })
  function renderHeader() {
    return renderCells(
      {
        actions,
        embedded,
        tree,
        prefix,
        pinned,
        scrolling,
        selectionWidth,
        items: horizontal.view.items,
        selectRowLabel: props.selectRowLabel,
        rowNumbers: props.rowNumbers,
        formatRowNumber: props.formatRowNumber,
        formatCount: props.formatCount,
        emptyText: props.emptyText,
        pendingLabel: props.pendingLabel,
        row: -1,
        display: undefined,
        activeColumn: activeRow === -1 ? activeColumn : undefined,
        states: undefined,
        editor: undefined,
        editorInvalid: false,
      },
      false,
      undefined,
      {
        render: header,
        selectAllLabel: props.selectAllLabel,
        itemCount: props.itemCount,
        project,
      },
    )
  }

  function editor(row: number, rowStart: number) {
    if (editSession.status !== 'editing' || row !== editSession.rowIndex) return
    const column = editSession.columnIndex
    const c = need(tracks.at(column - 1)).definition
    if (editSession.kind === 'text')
      return (
        <GridTextEditor
          inputRef={editorFocus.attach}
          label={c.header}
          value={editSession.draft}
          placeholder={editSession.placeholder}
          error={editSession.error}
          conflictHint={
            editSession.underlyingChanged ? props.conflictHintText : undefined
          }
          onValueChange={handleEditorChange}
          onEditorKey={handleEditorKey}
          onFocusEditor={handleEditorFocus}
          onBlurEditor={handleEditorBlur}
        />
      )
    const columnStart = horizontal.view.items.find(
      (item) => item.index === column - firstScrolling,
    )?.start
    if (!c.edit || (column >= firstScrolling && columnStart === undefined))
      return
    return (
      <Picker
        session={editSession}
        edit={c.edit}
        labels={props.editLabels}
        dates={props.dates}
        revealCell={revealCell}
        dispatch={dispatchEdit}
        boundary={boundary}
        offsets={offsets}
        rowStart={rowStart}
        horizontal={horizontal.offsets}
        columnStart={columnStart}
        hidden={pickerHidden(row, column)}
        inputRef={editorFocus.attach}
        conflictHint={
          editSession.underlyingChanged ? props.conflictHintText : undefined
        }
        onEditorKey={handleEditorKey}
        onFocusEditor={handleEditorFocus}
        onBlurEditor={handleEditorBlur}
      />
    )
  }

  function cellStates(display: DisplayRow<Row> | undefined, row: number) {
    if (display?.kind !== 'item' || !props.onCommit) return
    const rowId = display.id
    const states = new Map<
      string,
      { editable: boolean; pending: boolean; error: string | undefined }
    >()
    function add(track: Track<Row>, column: number) {
      const id = track.definition.id
      const status = editSnapshot.cellStatus?.(rowId, id)
      states.set(id, {
        editable: isCellEditable(editSnapshot, row, column),
        pending: isCommitPending(status),
        error: typeof status === 'object' ? status.error : undefined,
      })
    }
    pinned.forEach((track, index) => {
      add(track, index + 1)
    })
    for (const item of horizontal.view.items) {
      const track = scrolling.at(item.index)
      if (track) add(track, firstScrolling + item.index)
    }
    return states
  }

  function body(element: HTMLElement | null) {
    if (element) {
      setGridHeight(element, view.totalSize)
      if (!embedded) setSpacerWidth(element, width)
    }
  }

  function renderRows() {
    return table
      .getRowModel()
      .rows.map(({ original: { position, display } }) => {
        const { index } = position

        const rowKey =
          props.onCommit === undefined ? index : rowReactKey(display, index)
        return (
          <MountedRow
            key={rowKey}
            opened={display?.kind === 'item' && display.id === opened?.id}
            actions={actions}
            embedded={embedded}
            tree={tree}
            prefix={prefix}
            pinned={pinned}
            scrolling={scrolling}
            selectionWidth={selectionWidth}
            items={horizontal.view.items}
            selectRowLabel={props.selectRowLabel}
            rowNumbers={props.rowNumbers}
            formatRowNumber={props.formatRowNumber}
            formatCount={props.formatCount}
            emptyText={props.emptyText}
            pendingLabel={props.pendingLabel}
            Subscribe={table.Subscribe}
            rangeSelection={rangeSelection}
            row={index}
            start={position.start}
            measureElement={axis.measureElement}
            display={display}
            activeColumn={activeRow === index ? activeColumn : undefined}
            states={cellStates(display, index)}
            editor={editor(index, position.start)}
            editorInvalid={activeRow === index && editingInvalid}
          />
        )
      })
  }

  const { attach: attachRoot, node: rootNode } = root
  const twoTierHeader = embeddedConfig?.twoTierHeader === true
  return (
    <GridFrame
      fill={props.fill}
      bulkProbe={props.hasBulk ? bulkProbe.attach : undefined}
      bulk={props.hasBulk ? <SelectionBar focus={root.focus} /> : undefined}
      aboveBulk={props.aboveBulk || embeddedConfig?.bulkOpen === true}
      pasteLabels={resolving ? props.pasteLabels : undefined}
      cancelPaste={dismiss}
      rangeSelection={rangeSelection}
      ref={spacer(minWidth)}
      boundaryRef={picking ? attachBoundary : undefined}
      sampleRef={metrics.sample}
      embedded={embedded}
      announcement={announcement}
      announcementKey={sequence}
      number={
        props.rowNumbers === true
          ? props.formatRowNumber(Math.max(1, rowCount))
          : undefined
      }
      emptyText={!embedded && rowCount === 0 ? props.emptyText : undefined}
    >
      <GridRoot
        fill={props.fill}
        ref={attachRoot}
        rootNode={rootNode}
        embedded={embedded}
        panStrip={embeddedConfig?.horizontalStrip}
        label={props.label}
        rowCount={rowCount + 1}
        columnCount={columnCount}
        tree={tree}
        activeId={editing ? undefined : cellId(prefix, activeRow, activeColumn)}
        onKey={onKey}
        onRangeMove={onRangeMove}
        onRangeEnd={onRangeEnd}
        onFocus={onTableFocus}
        editingInvalid={editingInvalid}
        onInvalidGridPointerDown={handleInvalidGridPointerDown}
        onSurfacePointerDown={handleSurfacePointerDown}
      >
        <GridHeader
          measureRef={metrics.header}
          ref={spacer(width)}
          embedded={embedded}
          twoTier={twoTierHeader}
        >
          {renderHeader()}
        </GridHeader>
        <GridBody ref={body} embedded={embedded}>
          <Editing.Provider value={editing}>{renderRows()}</Editing.Provider>
        </GridBody>
      </GridRoot>
    </GridFrame>
  )
}
