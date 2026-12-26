import {
  GridCell,
  GridCellTrailing,
  GridCount,
  GridEditAffordance,
  GridErrorMarker,
  GridIndent,
  GridPendingMarker,
  GridRow,
  GridSpacer,
  GridToggle,
  GridValue,
  Skeleton,
  StatusDot,
} from '@aster/ui'
import {
  Fragment,
  memo,
  useLayoutEffect,
  useState,
  type ComponentProps,
  type FunctionComponent,
  type ReactNode,
  type PointerEvent,
} from 'react'
import { rangeEdges, type Band } from './range'
import { RangeRow } from './range-selection'
import { ariaIndices, type Cell } from './navigation'
import { RowCheckbox, SelectionHeader } from './selection-controls'
import type { GridSelection } from './row-selection'
import { Content } from './content'
import type { EditEvent } from './edit-session'
import {
  setColumnWidth,
  setPinnedStart,
  setRowY,
  setSpacerWidth,
} from './geometry'
import type { DisplayRow, GridColumn, GridProps } from './types'
import type { WindowAxis, WindowItem } from './window'

type RowActions = {
  edit: (event: EditEvent) => void
  editing: boolean
  editingInvalid: boolean
  focus: (visible: boolean) => void
  onExpandToggle: (id: string) => void
  onGroupToggle: (id: string) => void
  click: (row: number, id: string, shift: boolean) => void
  toggle: () => void
  setPendingClick: (cell: Cell | null) => void
  pendingClick: Cell | null
  updateCursor: (row: number, column: number) => void
  revealCell: (row: number, column: number) => void
  focusTable: () => void
  pressCell: (event: PointerEvent, cell: Cell) => boolean
  suppressClick: () => boolean
  bindAnchor: () => void
  onFill: (event: PointerEvent) => void
}

// Pointer handlers on retained rows need the latest committed cursor and editor.
export function useRowActions(actions: RowActions) {
  const [committed] = useState(() => {
    let current = actions
    return {
      read: () => current,
      publish(next: RowActions) {
        current = next
      },
    }
  })
  useLayoutEffect(() => {
    committed.publish(actions)
  })
  return committed
}

type CellState = {
  editable: boolean
  pending: boolean
  error: string | undefined
}

type Cells<Row> = Pick<
  GridProps<Row>,
  | 'selectRowLabel'
  | 'rowNumbers'
  | 'formatRowNumber'
  | 'formatCount'
  | 'emptyText'
> & {
  pendingLabel: string | undefined
  row: number
  display: DisplayRow<Row> | undefined
  activeColumn: number | undefined
  prefix: string
  tree: boolean
  embedded: boolean
  selectionWidth: number
  pinned: readonly Track<Row>[]
  scrolling: readonly Track<Row>[]
  items: readonly WindowItem[]
  states: ReadonlyMap<string, CellState> | undefined
  editor: ReactNode
  editorInvalid: boolean
  grip?: ReactNode
  line?: 'before' | 'after' | undefined
  actions: () => RowActions
}

type Header<Row> = {
  render: (track: Track<Row>, column: number) => ReactNode
  selectAllLabel: string
  itemCount: number
  project: (selection: GridSelection) => void
}

type RowProps<Row> = Cells<Row> & {
  opened: boolean
  Subscribe: FunctionComponent<{
    selector: (state: { rowSelection: Record<string, boolean> }) => boolean
    children: (selected: boolean) => ReactNode
  }>
  rangeSelection: ComponentProps<typeof RangeRow>['selection']
  start: number
  measureElement: WindowAxis['measureElement']
}

export function cellId(prefix: string, row: number, column: number) {
  return prefix + '-' + String(row) + '-' + String(column)
}
function geometry(width: number, offset?: number) {
  return (element: HTMLElement | null) => {
    if (!element) return
    setColumnWidth(element, width)
    if (offset !== undefined) setPinnedStart(element, offset)
  }
}
export function spacer(width: number) {
  return (element: HTMLElement | null) => {
    if (element) setSpacerWidth(element, width)
  }
}
export type Track<Row> = {
  definition: GridColumn<Row>
  width: number
  offset: number | undefined
}

function isDateColumn<Row>(column: GridColumn<Row>) {
  return column.edit?.kind === 'dateRange'
}
function hasPicker<Row>(column: GridColumn<Row>) {
  return column.edit !== undefined && column.edit.kind !== 'text'
}

export function renderCells<Row>(
  props: Cells<Row>,
  selected: boolean,
  band: Band | undefined,
  header?: Header<Row>,
) {
  const {
    row,
    display,
    activeColumn,
    prefix,
    tree,
    embedded,
    selectionWidth,
    pinned,
    scrolling,
    items,
    editor,
    actions,
  } = props
  const active = activeColumn !== undefined
  const editing = editor !== undefined
  const firstScrolling = pinned.length + 1
  const columnCount = firstScrolling + scrolling.length
  function id(row: number, column: number) {
    return cellId(prefix, row, column)
  }

  function guardTogglePointerDown() {
    if (actions().editingInvalid) {
      actions().edit({ type: 'reenter-grid' })
      return true
    }
    return false
  }

  function value(
    { definition: c, width }: Track<Row>,
    display: DisplayRow<Row> | undefined,
    active: boolean,
    row: number,
    column: number,
    isEditingCell: boolean,
    isPending: boolean,
    commitError: string | undefined,
    showAffordance: boolean,
  ) {
    if (display?.kind !== 'item') return <Skeleton shape="text" size="xs" />

    function startAffordanceEdit() {
      actions().setPendingClick(null)
      actions().edit({
        type: 'click-affordance',
        rowIndex: row,
        columnIndex: column,
      })
    }

    function activateLink(assistive: boolean) {
      if (!assistive && actions().suppressClick()) return false
      actions().setPendingClick(null)
      actions().updateCursor(row, column)
      actions().revealCell(row, column)
      actions().focusTable()
      return true
    }
    const contentActive = active && !editing

    const dataCell = c.cell(display.row)
    const body =
      isEditingCell && c.edit?.kind === 'text' ? (
        editor
      ) : (
        <>
          {isEditingCell && editor}
          <Content
            active={contentActive}
            cell={dataCell}
            width={width}
            emptyText={props.emptyText}
            pending={isPending}
            errorText={commitError}
            onLinkPress={activateLink}
          />
        </>
      )

    const trailing =
      !isEditingCell &&
      (isPending || commitError !== undefined || showAffordance) ? (
        <GridCellTrailing>
          {isPending && props.pendingLabel !== undefined && (
            <GridPendingMarker label={props.pendingLabel} />
          )}
          {commitError !== undefined && <GridErrorMarker />}
          {showAffordance && (
            <GridEditAffordance
              date={isDateColumn(c)}
              picker={hasPicker(c)}
              active={active}
              onEdit={startAffordanceEdit}
            />
          )}
        </GridCellTrailing>
      ) : null

    if (!c.rowHeader || !tree)
      return (
        <>
          {body}
          {trailing}
        </>
      )

    function toggle() {
      if (actions().editingInvalid) {
        actions().edit({ type: 'reenter-grid' })
        return
      }
      if (actions().editing) {
        actions().edit({
          type: 'pointer-down-cell',
          rowIndex: row,
          columnIndex: 1,
        })
      }
      if (display !== undefined) {
        actions().updateCursor(row, 1)
        if (!actions().editing) actions().focus(false)
        actions().onExpandToggle(display.id)
      }
    }
    return (
      <>
        <GridIndent depth={display.depth} leaf={!display.expandable}>
          {display.expandable && (
            <GridToggle
              expanded={display.expanded}
              label={dataCell.kind === 'text' ? dataCell.text : c.header}
              onToggle={toggle}
              onGuardPointerDown={guardTogglePointerDown}
            />
          )}
          {body}
        </GridIndent>
        {trailing}
      </>
    )
  }

  function activateFirst() {
    actions().setPendingClick(null)
    if (actions().editing) {
      actions().edit({
        type: 'pointer-down-cell',
        rowIndex: row,
        columnIndex: 0,
      })
      return false
    }
    actions().updateCursor(row, 0)
    return false
  }
  if (display?.kind === 'group') {
    const group = display
    function toggle() {
      if (actions().editingInvalid) {
        actions().edit({ type: 'reenter-grid' })
        return
      }
      activateFirst()
      if (!actions().editing) actions().focus(false)
      actions().onGroupToggle(group.id)
    }
    return (
      <GridCell
        id={id(row, 0)}
        colIndex={1}
        span={columnCount}
        active={active && !editing}
        pinned={false}
        embedded={embedded}
        onActivate={activateFirst}
      >
        <GridToggle
          depth={group.depth}
          label={group.label}
          expanded={!group.collapsed}
          onToggle={toggle}
          onGuardPointerDown={guardTogglePointerDown}
        />
        {group.hue !== undefined && <StatusDot hue={group.hue} />}
        <GridValue>{group.label}</GridValue>
        <GridCount
          count={group.count}
          format={props.formatCount}
          label={group.countLabel}
        />
      </GridCell>
    )
  }
  function toggleSelection(shift: boolean) {
    if (actions().editingInvalid) {
      actions().edit({ type: 'reenter-grid' })
      return
    }
    if (display?.kind === 'item') {
      actions().focus(false)
      actions().click(row, display.id, shift)
    } else if (row < 0) {
      actions().focus(false)
      actions().toggle()
    }
  }
  function cell(track: Track<Row>, column: number) {
    const { definition: c, offset } = track
    const { colIndex } = ariaIndices({ row, column })
    const isEditingCell = editing && column === activeColumn
    const isLoadedItem = row >= 0 && display?.kind === 'item'
    const state = props.states?.get(c.id)
    const editable = state?.editable === true
    const isPending = state?.pending === true
    const commitError = state?.error
    const isReadOnly = isLoadedItem && !editable
    const isInvalid = isEditingCell
      ? props.editorInvalid
      : commitError !== undefined
    const picker = editable && hasPicker(c)
    const showAffordance =
      !isEditingCell &&
      editable &&
      (c.rowHeader === true || picker) &&
      !isPending
    const editableText = editable && c.rowHeader !== true && !isPending
    const isCellActive = active && column === activeColumn
    const fillHandle =
      !embedded &&
      !editing &&
      props.states !== undefined &&
      (band
        ? band.handle === true && column === band.right
        : isCellActive && editable && !isPending)

    function activate(event: React.PointerEvent) {
      if (actions().editing) {
        actions().setPendingClick(null)
        if (isEditingCell) return false
        actions().edit({
          type: 'pointer-down-cell',
          rowIndex: row,
          columnIndex: column,
        })
        return false
      }
      const capture =
        isLoadedItem && actions().pressCell(event, { row, column })
      if (isLoadedItem && actions().suppressClick()) {
        actions().bindAnchor()
        actions().setPendingClick(null)
        return false
      }
      const wasActive = isCellActive
      actions().setPendingClick(wasActive && editable ? { row, column } : null)
      actions().updateCursor(row, column)
      return capture
    }

    function startFill(event: PointerEvent) {
      actions().onFill(event)
    }
    function release() {
      const pending = actions().pendingClick
      actions().setPendingClick(null)
      if (
        actions().editing ||
        actions().suppressClick() ||
        pending === null ||
        pending.row !== row ||
        pending.column !== column
      )
        return
      actions().edit({
        type: 'click-active-cell',
        rowIndex: row,
        columnIndex: column,
        wasActive: true,
        isLinkText: false,
      })
    }

    return (
      <GridCell
        key={c.id}
        ref={geometry(track.width, embedded ? undefined : offset)}
        id={id(row, column)}
        line={props.line}
        headerLabel={row < 0 ? c.header : undefined}
        rowHeader={display !== undefined && c.rowHeader}
        sort={row < 0 ? c.sort : undefined}
        colIndex={colIndex}
        active={isCellActive}
        range={rangeEdges(band, column)}
        filling={
          band?.filling === true && column >= band.left && column <= band.right
        }
        onFill={fillHandle ? startFill : undefined}
        editing={isEditingCell}
        readOnly={isReadOnly}
        busy={isPending}
        invalid={isInvalid}
        picker={picker}
        editableText={editableText && !picker}
        pinned={offset !== undefined}
        embedded={embedded}
        align={c.align}
        onActivate={activate}
        onRelease={row >= 0 ? release : undefined}
      >
        {header
          ? header.render(track, column)
          : value(
              track,
              display,
              isCellActive,
              row,
              column,
              isEditingCell,
              isPending,
              commitError,
              showAffordance,
            )}
      </GridCell>
    )
  }
  function scrollingCells() {
    let previousEnd = 0
    return items.map((item) => {
      const track = scrolling.at(item.index)
      if (!track) return null
      const gap = item.start - previousEnd
      previousEnd = item.end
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
        grip={props.grip}
        line={props.line}
        headerLabel={header?.selectAllLabel}
        colIndex={1}
        pinned
        embedded={embedded}
        active={active && activeColumn === 0 && !editing}
        onActivate={activateFirst}
      >
        {header ? (
          <SelectionHeader
            label={header.selectAllLabel}
            disabled={header.itemCount === 0}
            toggle={toggleSelection}
            project={header.project}
          />
        ) : display === undefined ? (
          <Skeleton shape="text" size="xs" />
        ) : (
          <>
            <RowCheckbox
              id={display.id}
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

function DataRow<Row>(props: RowProps<Row>) {
  const {
    row: index,
    start,
    measureElement,
    display,
    Subscribe,
    rangeSelection,
    embedded,
    tree,
  } = props
  function measure(element: HTMLElement | null) {
    if (element) setRowY(element, start)
    measureElement(element)
  }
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

  function selected(state: { rowSelection: Record<string, boolean> }) {
    return (
      display?.kind === 'item' && Object.hasOwn(state.rowSelection, display.id)
    )
  }
  return (
    <Subscribe selector={selected}>
      {(checked) => (
        <RangeRow selection={rangeSelection} row={index}>
          {(band) => (
            <GridRow
              opened={props.opened}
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
              selected={display?.kind === 'item' ? checked : undefined}
            >
              {renderCells(props, checked, band)}
            </GridRow>
          )}
        </RangeRow>
      )}
    </Subscribe>
  )
}

function sameTracks<Row>(a: readonly Track<Row>[], b: readonly Track<Row>[]) {
  return (
    a === b ||
    (a.length === b.length &&
      a.every((track, i) => {
        const next = b.at(i)
        return (
          next?.definition === track.definition &&
          next.width === track.width &&
          next.offset === track.offset
        )
      }))
  )
}

function sameStates(
  a: ReadonlyMap<string, CellState> | undefined,
  b: ReadonlyMap<string, CellState> | undefined,
) {
  if (a === b) return true
  if (!a || !b || a.size !== b.size) return false
  for (const [key, state] of a) {
    const next = b.get(key)
    if (
      !next ||
      next.editable !== state.editable ||
      next.pending !== state.pending ||
      next.error !== state.error
    )
      return false
  }
  return true
}

export function sameSurface(
  a: Record<string, unknown>,
  b: Record<string, unknown>,
) {
  const next = new Map(Object.entries(b))
  return (
    Object.keys(a).length === next.size &&
    Object.entries(a).every(
      ([key, value]) => next.has(key) && Object.is(next.get(key), value),
    )
  )
}

function sameRow<Row>(a: RowProps<Row>, b: RowProps<Row>) {
  const { pinned, scrolling, states, ...prev } = a
  const {
    pinned: nextPinned,
    scrolling: nextScrolling,
    states: nextStates,
    ...next
  } = b
  return (
    sameSurface(prev, next) &&
    sameTracks(pinned, nextPinned) &&
    sameTracks(scrolling, nextScrolling) &&
    sameStates(states, nextStates)
  )
}

export const MountedRow = memo(DataRow, sameRow) as typeof DataRow
