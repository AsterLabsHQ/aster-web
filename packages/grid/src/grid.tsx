import {
  GridBody,
  GridCell,
  GridCount,
  GridFrame,
  GridHeader,
  GridHeaderLabel,
  GridIndent,
  GridRoot,
  GridRow,
  GridSelection,
  GridSpacer,
  GridToggle,
  GridValue,
  Menu,
  MenuItem,
  ResizeHandle,
  Skeleton,
  useDensity,
  useGridFocus,
  useHandleFocus,
  useGridMetrics,
} from '@aster/ui'
import {
  columnPinningFeature,
  columnSizingFeature,
  rowSelectionFeature,
  tableFeatures,
  useTable,
} from '@tanstack/react-table'
import {
  Fragment,
  useEffect,
  useEffectEvent,
  useId,
  useMemo,
  useLayoutEffect,
  useState,
  type KeyboardEvent,
} from 'react'
import { Content } from './content'
import {
  setColumnWidth,
  setGridHeight,
  setGridX,
  setPinnedStart,
  setRowY,
  setSpacerWidth,
} from './geometry'
import {
  ariaIndices,
  navigate,
  overscan,
  windowRange,
  type Cell,
} from './navigation'
import type { DisplayRow, GridColumn, GridProps } from './types'
import { useRect, useWindow } from './window'

const features = tableFeatures({
  columnSizingFeature,
  columnPinningFeature,
  rowSelectionFeature,
})
const reserve = 96

function geometry(width: number, offset?: number) {
  return (element: HTMLElement | null) => {
    if (!element) return
    setColumnWidth(element, width)
    if (offset !== undefined) setPinnedStart(element, offset)
  }
}
function spacer(width: number) {
  return (element: HTMLElement | null) => {
    if (element) setSpacerWidth(element, width)
  }
}
type Preview = { id: string; width: number }
type Track<Row> = {
  definition: GridColumn<Row>
  width: number
  offset: number | undefined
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

function useGrid<Row>(props: GridProps<Row>) {
  const { columns, getRow, rowCount, selection, embedded } = props
  const isEmbedded = embedded !== undefined
  const [cursor, setCursor] = useState<Cell>({ row: 0, column: 0 })
  const [preview, setPreview] = useState<Preview>()
  const root = useGridFocus()
  const handle = useHandleFocus()
  const density = useDensity()
  const prefix = useId()
  const columnCount = columns.length + 1
  const rawRow = isEmbedded ? embedded.activeRow : cursor.row
  const activeRow = rowCount <= 0 ? -1 : Math.min(rawRow, rowCount - 1)
  const current = activeRow < 0 ? undefined : getRow(activeRow)
  const activeColumn =
    current?.kind === 'group' ? 0 : Math.min(cursor.column, columns.length)
  const metrics = useGridMetrics()
  const viewport = useRect(root.node)
  const headerSize = useRect(metrics.headerNode)
  const sample = useRect(metrics.sampleNode)
  const estimate = sample.height
  const visibleHeight =
    !isEmbedded && estimate > 0 && headerSize.height > 0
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
  )
  const view = isEmbedded ? embedded.sharedVertical.view : vertical.view
  const axis = isEmbedded ? embedded.sharedVertical : vertical.axis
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
  }, [start, end, ready])

  const layout = useMemo(
    () => columnLayout(columns, preview),
    [columns, preview],
  )
  const data = useMemo(
    () =>
      view.items
        .filter((v) => v.index < rowCount)
        .map((v) => ({ position: v, display: getRow(v.index) })),
    [view.items, getRow, rowCount],
  )
  const rowSelection = useMemo(
    () =>
      Object.fromEntries(
        data.flatMap(({ display }) =>
          display?.kind === 'item' && selection.has(display.id)
            ? [[display.id, true as const]]
            : [],
        ),
      ),
    [data, selection],
  )
  const table = useTable({
    features,
    columns: layout.definitions,
    data,
    state: { columnPinning: layout.columnPinning, rowSelection },
  })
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
    activeColumn,
    activeRow,
    columnCount,
    view,
    axis,
    table,
    tree,
    root,
    handle,
    prefix,
    selectionWidth,
    pinned,
    metrics,
    minWidth,
    scrolling,
    firstScrolling,
    width,
    horizontal,
    setCursor,
    setPreview,
    current,
    tracks,
  }
}

export function Grid<Row>(props: GridProps<Row>) {
  const { rowCount, selection, onColumnResize, onGroupToggle, onExpandToggle } =
    props
  const {
    activeColumn,
    activeRow,
    columnCount,
    view,
    axis,
    table,
    tree,
    root,
    handle,
    prefix,
    selectionWidth,
    pinned,
    metrics,
    minWidth,
    scrolling,
    firstScrolling,
    width,
    horizontal,
    setCursor,
    setPreview,
    current,
    tracks,
  } = useGrid(props)
  const embeddedConfig = props.embedded
  const embedded = embeddedConfig !== undefined
  function updateCursor(row: number, column: number) {
    if (embeddedConfig) {
      setCursor((prev) => (prev.column === column ? prev : { row: 0, column }))
      embeddedConfig.onActiveRowChange(row)
    } else {
      setCursor({ row, column })
    }
  }
  function onTableFocus() {
    if (!embeddedConfig) return
    if (activeRow >= 0) axis.scrollToIndex(activeRow, 'auto')
    else axis.scrollToOffset(0)
    if (activeColumn >= firstScrolling)
      horizontal.axis.scrollToIndex(activeColumn - firstScrolling, 'auto')
  }
  function id(row: number, column: number) {
    return prefix + '-' + String(row) + '-' + String(column)
  }
  function select(display: DisplayRow<Row> | undefined, force = false) {
    if (display?.kind !== 'item') return
    const next = new Set(selection)
    if (!force && next.has(display.id)) next.delete(display.id)
    else next.add(display.id)
    props.onSelectionChange(next)
  }
  function move(row: number, column: number) {
    if (row >= 0 && props.getRow(row)?.kind === 'group') column = 0
    updateCursor(row, column)
    if (row >= 0) axis.scrollToIndex(row)
    else axis.scrollToOffset(0)
    if (column >= firstScrolling)
      horizontal.axis.scrollToIndex(column - firstScrolling)
    else horizontal.axis.scrollToOffset(0)
  }
  const [menuColumn, setMenuColumn] = useState<number>()
  const [resizing, setResizing] = useState(false)
  const activeWidth = tracks.at(activeColumn - 1)?.width
  useLayoutEffect(() => {
    if (resizing && activeColumn >= firstScrolling)
      horizontal.axis.scrollToIndex(activeColumn - firstScrolling, 'end')
  }, [resizing, activeWidth, activeColumn, firstScrolling, horizontal.axis])
  function onKey(event: KeyboardEvent<HTMLElement>) {
    if (event.target !== event.currentTarget) return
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
    const action = navigate(
      event,
      { row: activeRow, column: activeColumn },
      rowCount,
      columnCount,
      page,
      expansion,
    )
    if (action === undefined) return
    event.preventDefault()
    if (typeof action === 'object') {
      move(action.row, action.column)
      return
    }
    switch (action) {
      case 'toggle':
      case 'select':
        select(current, action === 'select')
        break
      case 'resize':
        if (activeColumn >= firstScrolling)
          horizontal.axis.scrollToIndex(activeColumn - firstScrolling, 'end')
        setResizing(true)
        handle.focus()
        break
      case 'expand':
      case 'activate':
        if (activeRow < 0 && activeColumn > 0) {
          move(activeRow, activeColumn)
          setMenuColumn(activeColumn)
        } else if (current?.kind === 'group') onGroupToggle(current.id)
        else if (current?.kind === 'item') {
          const cell = column?.cell(current.row)
          if (action === 'activate' && cell?.kind === 'link') cell.onOpen()
          else if (expansion !== undefined) onExpandToggle(current.id)
        }
        break
    }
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
        <GridHeaderLabel sort={c.sort}>{c.header}</GridHeaderLabel>
        <Menu
          inGrid
          gridRef={root.ref}
          open={menuColumn === column}
          onOpenChange={(open) => {
            if (open) updateCursor(-1, column)
            setMenuColumn(open ? column : undefined)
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
  function value(
    { definition: c, width }: Track<Row>,
    display: DisplayRow<Row> | undefined,
    active: boolean,
    row: number,
  ) {
    if (display?.kind !== 'item') return <Skeleton shape="text" size="xs" />
    const data = c.cell(display.row)
    const content = (
      <Content
        active={active}
        cell={data}
        width={width}
        emptyText={props.emptyText}
      />
    )
    if (!c.rowHeader || !tree) return content
    function toggle() {
      if (display !== undefined) {
        updateCursor(row, 1)
        root.focus()
        onExpandToggle(display.id)
      }
    }
    return (
      <GridIndent depth={display.depth} leaf={!display.expandable}>
        {display.expandable && (
          <GridToggle
            expanded={display.expanded}
            label={data.kind === 'text' ? data.text : c.header}
            onToggle={toggle}
          />
        )}
        {content}
      </GridIndent>
    )
  }
  function cells(row: number, display?: DisplayRow<Row>, selected = false) {
    const active = row === activeRow
    function activateFirst() {
      updateCursor(row, 0)
    }
    if (display?.kind === 'group') {
      const group = display
      function toggle() {
        activateFirst()
        root.focus()
        onGroupToggle(group.id)
      }
      return (
        <GridCell
          id={id(row, 0)}
          colIndex={1}
          span={columnCount}
          active={active}
          pinned={false}
          embedded={embedded}
          onActivate={activateFirst}
        >
          <GridToggle
            label={group.label}
            expanded={!group.collapsed}
            onToggle={toggle}
          />
          <GridValue>{group.label}</GridValue>
          <GridCount
            count={group.count}
            format={props.formatCount}
            label={group.countLabel}
          />
        </GridCell>
      )
    }
    function toggleSelection() {
      select(display)
    }
    function cell(track: Track<Row>, column: number) {
      const { definition: c, offset } = track
      const { colIndex } = ariaIndices({ row, column })
      function activate() {
        updateCursor(row, column)
        if (display?.kind === 'item') {
          const content = c.cell(display.row)
          if (content.kind === 'link') content.onOpen()
        }
      }
      return (
        <GridCell
          key={c.id}
          ref={geometry(track.width, embedded ? undefined : offset)}
          id={id(row, column)}
          headerLabel={row < 0 ? c.header : undefined}
          rowHeader={display !== undefined && c.rowHeader}
          sort={row < 0 ? c.sort : undefined}
          colIndex={colIndex}
          active={active && column === activeColumn}
          pinned={offset !== undefined}
          embedded={embedded}
          align={c.align}
          onActivate={activate}
        >
          {row < 0
            ? header(track, column)
            : value(track, display, active && column === activeColumn, row)}
        </GridCell>
      )
    }
    function scrollingCells() {
      return horizontal.view.items.map((item, i, items) => {
        const track = scrolling.at(item.index)
        if (!track) return null
        const gap = item.start - (i === 0 ? 0 : need(items.at(i - 1)).end)
        return (
          <Fragment key={track.definition.id}>
            {gap > 0 && <GridSpacer ref={spacer(gap)} embedded={embedded} />}
            {cell(track, item.index + firstScrolling)}
          </Fragment>
        )
      })
    }
    return (
      <>
        <GridCell
          ref={geometry(selectionWidth, embedded ? undefined : 0)}
          id={id(row, 0)}
          headerLabel={row < 0 ? props.selectionHeader : undefined}
          colIndex={1}
          pinned
          embedded={embedded}
          active={active && activeColumn === 0}
          onActivate={activateFirst}
        >
          {row < 0 ? (
            <GridSelection label={props.selectionHeader} />
          ) : display === undefined ? (
            <Skeleton shape="text" size="xs" />
          ) : (
            <>
              <GridSelection
                label={props.selectRowLabel(display.row)}
                checked={selected}
                onToggle={toggleSelection}
              />
              {props.rowNumbers === true && (
                <GridValue muted>{props.formatRowNumber(row + 1)}</GridValue>
              )}
            </>
          )}
        </GridCell>
        {pinned.map((track, i) => cell(track, i + 1))}
        {scrollingCells()}
      </>
    )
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
        const expanded =
          display?.kind === 'item' && display.expandable
            ? display.expanded
            : undefined
        if (
          tree &&
          display?.kind === 'item' &&
          (display.posInSet === undefined ||
            !Number.isInteger(display.posInSet) ||
            !Number.isInteger(display.setSize) ||
            display.posInSet < 1 ||
            display.posInSet > display.setSize)
        )
          throw Error('GRID_TREE_POSITION')
        function measure(element: HTMLElement | null) {
          if (element) setRowY(element, position.start)
          axis.measureElement(element)
        }
        function render(selected: boolean) {
          return (
            <GridRow
              index={index}
              ref={measure}
              kind={display?.kind}
              busy={display === undefined}
              embedded={embedded}
              level={
                tree && display?.kind === 'item' ? display.depth + 1 : undefined
              }
              posInSet={
                tree && display?.kind === 'item' ? display.posInSet : undefined
              }
              setSize={
                tree && display?.kind === 'item' ? display.setSize : undefined
              }
              expanded={expanded}
              selected={display?.kind === 'item' ? selected : undefined}
            >
              {cells(index, display, selected)}
            </GridRow>
          )
        }
        function selected(state: typeof table.state) {
          return (
            display?.kind === 'item' &&
            Object.hasOwn(state.rowSelection, display.id)
          )
        }
        return (
          <table.Subscribe key={index} selector={selected}>
            {render}
          </table.Subscribe>
        )
      })
  }
  const twoTierHeader = embeddedConfig?.twoTierHeader === true
  return (
    <GridFrame
      ref={spacer(minWidth)}
      sampleRef={metrics.sample}
      embedded={embedded}
      number={
        props.rowNumbers === true
          ? props.formatRowNumber(Math.max(1, rowCount))
          : undefined
      }
      emptyText={!embedded && rowCount === 0 ? props.emptyText : undefined}
    >
      <GridRoot
        ref={root.attach}
        rootNode={root.node}
        embedded={embedded}
        panStrip={embeddedConfig?.horizontalStrip}
        label={props.label}
        rowCount={rowCount + 1}
        columnCount={columnCount}
        tree={tree}
        activeId={id(activeRow, activeColumn)}
        onKey={onKey}
        onFocus={embedded ? onTableFocus : undefined}
      >
        <GridHeader
          measureRef={metrics.header}
          ref={spacer(width)}
          embedded={embedded}
          twoTier={twoTierHeader}
        >
          {cells(-1)}
        </GridHeader>
        <GridBody ref={body} embedded={embedded}>
          {renderRows()}
        </GridBody>
      </GridRoot>
    </GridFrame>
  )
}
