import { GridBody, GridFrame, GridHeader, GridRoot } from '@aster/ui'
import {
  memo,
  useLayoutEffect,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import { useCellCursor } from './cell-cursor'
import { CellEditor, editorStart, usePickerBoundary } from './cell-editor'
import { cellStates } from './cell-states'
import { useCommits } from './commits'
import { Editing } from './content'
import { assertEditLabels } from './edit-labels'
import type { GridEditSnapshot } from './edit-session'
import { useFollowOpened } from './follow-opened'
import { setGridHeight, setSpacerWidth } from './geometry'
import { onGridKey } from './grid-keys'
import {
  cellId,
  MountedRow,
  renderCells,
  sameSurface,
  spacer,
  useRowActions,
} from './grid-row'
import { useGridWrites } from './grid-writes'
import { HeaderCell } from './header-cell'
import type { Cell } from './navigation'
import { rowIndices } from './range'
import { isSelected, type GridSelection } from './row-selection'
import {
  SelectionBar,
  PendingCheckbox,
  SelectionContext,
  useRowSelection,
} from './selection-controls'
import type { DisplayRow, GridProps } from './types'
import { useEditing } from './use-editing'
import { useGrid, type SurfaceProps } from './use-grid'
import { useRowOrder } from './use-row-order'

function rowReactKey<Row>(
  display: DisplayRow<Row> | undefined,
  index: number,
): string {
  if (display?.kind === 'item')
    return JSON.stringify([display.groupId, display.id])
  if (display?.kind === 'group') return 'group-' + display.id
  return 'unloaded-' + String(index)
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
  const { rowCount, commands, resultKey, layoutRevision, opened } = props
  const grid = useGrid(props)
  const {
    activeColumn,
    activeRow,
    announcement,
    axis,
    columnCount,
    data,
    dispatchNavigation,
    editSession,
    editingState,
    firstScrolling,
    handle,
    horizontal,
    metrics,
    minWidth,
    mounted,
    pinned,
    pinnedWidth,
    prefix,
    root,
    scrolling,
    selectionWidth,
    sequence,
    table,
    tracks,
    tree,
    view,
    width,
  } = grid
  const { attach: attachBulk } = grid.bulkProbe
  assertEditLabels(props)
  const embeddedConfig = props.embedded
  const embedded = embeddedConfig !== undefined
  function announce(message: string) {
    dispatchNavigation({ kind: 'announce', message })
  }

  function getRow(index: number) {
    return mounted.has(index) ? mounted.get(index) : props.getRow(index)
  }
  const snapshot: GridEditSnapshot<Row> = {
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
    columns: snapshot.columns,
    getRow,
    rowCount,
    resultKey,
  }
  const cursor = useCellCursor({ props, grid, source, announce })
  const order = useRowOrder(props, grid, cursor, announce)
  const { range, reveal, revealActive, bindAnchor, goTo } = cursor
  const commit = useCommits(props, grid, announce)
  const writes = useGridWrites(
    props,
    root,
    snapshot,
    source,
    cursor.anchor,
    range.current,
    range.copy,
    cursor.selectBounds,
    commit,
  )
  const { dispatch, focusTable, onEditorKey } = useEditing({
    props,
    grid,
    snapshot,
    cursor,
    commit,
    announce,
    onBegin: () => {
      writes.cancel()
      range.interrupt()
      range.collapse()
    },
  })
  useFollowOpened(props, grid, cursor)

  function onRangeMove(event: PointerEvent) {
    order.track(event)
    range.move(event)
  }
  function onRangeEnd(event: PointerEvent) {
    order.end(event)
    const gesture = range.end(event)
    if (gesture) writes.fill(gesture.range, gesture.extended)
  }
  function onFill(event: PointerEvent) {
    bindAnchor()
    root.focus(false)
    if (event.isTrusted) root.capture(event.pointerId)
    range.beginFill(event)
  }
  function onTableFocus() {
    if (editSession.status === 'editing') dispatch({ type: 'reenter-grid' })
    else revealActive(activeRow)
  }
  function onSurfacePointerDown() {
    if (editSession.status === 'idle') focusTable()
    else dispatch({ type: 'pointer-down-cell', rowIndex: -1, columnIndex: 0 })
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

  const [resizing, setResizing] = useState(false)
  const activeWidth = tracks.at(activeColumn - 1)?.width
  useLayoutEffect(() => {
    if (resizing && activeColumn >= firstScrolling)
      horizontal.axis.scrollToIndex(activeColumn - firstScrolling, 'end')
  }, [resizing, activeWidth, activeColumn, firstScrolling, horizontal.axis])

  function onResize() {
    if (activeColumn >= firstScrolling)
      horizontal.axis.scrollToIndex(activeColumn - firstScrolling, 'end')
    setResizing(true)
    handle.focus()
  }
  function onKey(event: KeyboardEvent<HTMLElement>) {
    onGridKey(event, {
      props,
      grid,
      source,
      snapshot,
      cursor,
      onWriteKey: writes.key,
      onOrderKey: order.key,
      dispatch,
      onResize,
    })
  }

  const editing = editSession.status === 'editing'
  const editingInvalid = editing && editSession.error !== undefined
  const picking = editing && editSession.kind !== 'text'
  const { boundary, attachBoundary } = usePickerBoundary(
    activeColumn >= firstScrolling ? pinnedWidth : 0,
    grid.viewport.width,
    grid.headerSize.height,
    embeddedConfig?.sharedVertical.visibleHeight ?? grid.visibleHeight,
  )
  const [pendingClick, setPendingClick] = useState<Cell | null>(null)
  const { read: actions } = useRowActions({
    editing,
    editingInvalid,
    edit: dispatch,
    focus: root.focus,
    onExpandToggle: props.onExpandToggle,
    onGroupToggle: props.onGroupToggle,
    click: commands.click,
    toggle: commands.toggle,
    setPendingClick,
    pendingClick,
    updateCursor: goTo,
    revealCell: reveal,
    focusTable,
    pressCell: range.press,
    suppressClick: range.suppressed,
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
        render: (track, column) => (
          <HeaderCell
            props={props}
            grid={grid}
            track={track}
            column={column}
            disabled={editingInvalid}
            onMenu={() => {
              goTo(-1, column)
            }}
            onResizeEnd={() => {
              setResizing(false)
              root.focus()
            }}
          />
        ),
        selectAllLabel: props.selectAllLabel,
        itemCount: props.itemCount,
        project,
      },
    )
  }

  function editor(row: number, rowStart: number) {
    if (editSession.status !== 'editing' || row !== editSession.rowIndex) return
    const place = editorStart(grid, editSession)
    return (
      place && (
        <CellEditor
          props={props}
          grid={grid}
          session={editSession}
          rowStart={rowStart}
          columnStart={place.start}
          boundary={boundary}
          dispatch={dispatch}
          reveal={reveal}
          onEditorKey={onEditorKey}
        />
      )
    )
  }

  function body(element: HTMLElement | null) {
    if (element) {
      setGridHeight(element, view.totalSize)
      if (!embedded) setSpacerWidth(element, width)
    }
  }

  function renderRows() {
    return data.map(({ position, display }) => {
      const { index } = position

      const rowKey =
        !props.onCommit && !props.ordering ? index : rowReactKey(display, index)
      return (
        <MountedRow
          key={rowKey}
          grip={order.grip(index, display)}
          line={order.line?.index === index ? order.line.side : undefined}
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
          rangeSelection={range.selection}
          row={index}
          start={position.start}
          measureElement={axis.measureElement}
          display={display}
          activeColumn={activeRow === index ? activeColumn : undefined}
          states={
            display?.kind === 'item' && props.onCommit
              ? cellStates(grid, snapshot, display.id, index)
              : undefined
          }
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
      bulkProbe={props.hasBulk ? attachBulk : undefined}
      bulk={props.hasBulk ? <SelectionBar focus={root.focus} /> : undefined}
      aboveBulk={props.aboveBulk || embeddedConfig?.bulkOpen === true}
      pasteLabels={writes.resolving ? props.pasteLabels : undefined}
      cancelPaste={writes.dismiss}
      rangeSelection={range.selection}
      ref={spacer(minWidth)}
      boundaryRef={picking ? attachBoundary : undefined}
      sampleRef={metrics.sample}
      embedded={embedded}
      announcement={announcement}
      ordering={props.ordering !== undefined}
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
        onInvalidGridPointerDown={() => {
          dispatch({ type: 'reenter-grid' })
        }}
        onSurfacePointerDown={onSurfacePointerDown}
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
