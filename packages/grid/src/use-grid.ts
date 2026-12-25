import {
  useDensity,
  useEditorFocus,
  useGridFocus,
  useGridMetrics,
  useHandleFocus,
} from '@aster/ui'
import {
  useEffect,
  useEffectEvent,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useReducer,
  useState,
} from 'react'
import { need, useColumns } from './columns'
import {
  idleEditSession,
  type EditSession,
  type EditTransition,
} from './edit-session'
import { setGridX } from './geometry'
import { useMountedRows } from './mounted-rows'
import { overscan, windowRange } from './navigation'
import type { Cursor } from './range'
import type { useRowSelection } from './selection-controls'
import type { GridProps } from './types'
import { useObservedRef, useRect, useWindow } from './window'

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

// The surface gets everything but the chosen rows, which its parts read themselves.
export type SurfaceProps<Row, P = GridProps<Row>> =
  P extends GridProps<Row>
    ? Omit<P, 'selection' | 'onSelectionChange' | 'bulkBar'> & {
        aboveBulk: boolean
        hasBulk: boolean
        commands: ReturnType<typeof useRowSelection<Row>>['commands']
      }
    : never
// What the grid shows: the active cell, the rows and columns in view, and the sizes of both.
export function useGrid<Row>(props: SurfaceProps<Row>) {
  const { columns, getRow, rowCount, embedded } = props
  const isEmbedded = embedded !== undefined
  const [{ cursor, announcement, sequence }, dispatchNavigation] = useReducer(
    navigateGrid,
    { cursor: { row: 0, column: 0 }, announcement: '', sequence: 0 },
  )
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

  const data = useMemo(
    () =>
      view.items
        .filter((v) => v.index < rowCount)
        .map((v) => ({ position: v, display: mounted.get(v.index) })),
    [view.items, mounted, rowCount],
  )
  const {
    pinned,
    scrolling,
    tracks,
    firstScrolling,
    minWidth,
    pinnedWidth,
    scrollingWidth,
    ...columnRest
  } = useColumns({
    columns,
    data,
    sampleWidth: sample.width,
    viewportWidth: viewport.width,
  })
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
    ...columnRest,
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
    pinned,
    metrics,
    bulkProbe,
    minWidth,
    scrolling,
    firstScrolling,
    horizontal,
    dispatchNavigation,
    announcement,
    sequence,
    current,
    mounted,
    tracks,
    data,
  }
}

export type GridView<Row> = ReturnType<typeof useGrid<Row>>
