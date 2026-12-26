import { isNativeComposing } from '@aster/ui'
import type { KeyboardEvent } from 'react'
import type { CellCursor } from './cell-cursor'
import { canStartEditing } from './edit-access'
import { isImeKeyEvent, isPrintableEditKey } from './edit-keys'
import type { EditEvent, GridEditSnapshot } from './edit-session'
import { navigate } from './navigation'
import { corner, type RangeSource } from './range'
import type { GridView, SurfaceProps } from './use-grid'

const extending: ReadonlySet<string> = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'PageUp',
  'PageDown',
  'Home',
  'End',
])

// What each key does while no editor is open.
export function onGridKey<Row>(
  event: KeyboardEvent<HTMLElement>,
  {
    props,
    grid,
    source,
    snapshot,
    cursor: { anchor, range, reveal, bindAnchor, move },
    onWriteKey,
    onOrderKey,
    dispatch,
    onResize,
  }: {
    readonly props: SurfaceProps<Row>
    readonly grid: Pick<
      GridView<Row>,
      | 'activeColumn'
      | 'activeRow'
      | 'columnCount'
      | 'current'
      | 'editSession'
      | 'setMenuColumn'
      | 'tracks'
      | 'view'
    >
    readonly source: RangeSource<Row>
    readonly snapshot: GridEditSnapshot<Row>
    readonly cursor: CellCursor<Row>
    // Copy, cut, fill, undo and the like. True when the key was one of them.
    readonly onWriteKey: (event: KeyboardEvent<HTMLElement>) => boolean
    readonly onOrderKey: (action: 'menu' | 'cancel' | -1 | 1) => boolean
    readonly dispatch: (event: EditEvent) => void
    readonly onResize: () => void
  },
) {
  const {
    activeColumn,
    activeRow,
    columnCount,
    current,
    editSession,
    setMenuColumn,
    tracks,
    view,
  } = grid
  const { commands, rowCount } = props
  if (event.target !== event.currentTarget) return
  if (
    editSession.status === 'editing' ||
    isImeKeyEvent(event, isNativeComposing(event))
  )
    return
  if (event.key === 'Escape') onOrderKey('cancel')
  if (
    !event.ctrlKey &&
    !event.metaKey &&
    ((event.altKey &&
      !event.shiftKey &&
      (event.key === 'ArrowUp' || event.key === 'ArrowDown') &&
      onOrderKey(event.key === 'ArrowUp' ? -1 : 1)) ||
      (!event.altKey &&
        (event.key === 'ContextMenu' ||
          (event.shiftKey && event.key === 'F10')) &&
        onOrderKey('menu')))
  ) {
    event.preventDefault()
    return
  }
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
  if (onWriteKey(event)) {
    event.preventDefault()
    return
  }
  const column =
    activeColumn === 0 ? undefined : tracks.at(activeColumn - 1)?.definition
  const expansion =
    column?.rowHeader === true && current?.kind === 'item' && current.expandable
      ? current.expanded
      : undefined
  const page =
    view.range === null ? 1 : view.range.endIndex - view.range.startIndex + 1
  if (event.key === 'Escape') {
    range.interrupt()
    if (range.collapse()) reveal(activeRow, activeColumn)
    return
  }
  if (event.shiftKey && corner(source, anchor) && extending.has(event.key)) {
    event.preventDefault()
    range.interrupt()
    bindAnchor()
    range.key(event.key, event.ctrlKey || event.metaKey, page)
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
      canStartEditing(snapshot, activeRow, activeColumn)
    ) {
      event.preventDefault()
      dispatch({
        type: 'printable-key',
        rowIndex: activeRow,
        columnIndex: activeColumn,
        input,
      })
    }
    return
  }
  range.interrupt()
  if (action === 'edit') {
    if (canStartEditing(snapshot, activeRow, activeColumn)) {
      event.preventDefault()
      dispatch({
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
      commands.key(activeRow, range.current(), action === 'select')
      break
    case 'resize':
      onResize()
      break
    case 'expand':
    case 'activate':
      if (range.collapse()) reveal(activeRow, activeColumn)
      if (activeRow < 0 && activeColumn > 0) {
        move(activeRow, activeColumn)
        if (column?.onSort && !event.shiftKey) column.onSort()
        else setMenuColumn(column?.id)
      } else if (current?.kind === 'group') props.onGroupToggle(current.id)
      else if (current?.kind === 'item') {
        if (
          action === 'activate' &&
          column?.rowHeader !== true &&
          canStartEditing(snapshot, activeRow, activeColumn)
        ) {
          dispatch({
            type: 'enter-key',
            rowIndex: activeRow,
            columnIndex: activeColumn,
          })
          break
        }
        const cell = column?.cell(current.row)
        if (action === 'activate' && cell?.kind === 'link') cell.onOpen()
        else if (expansion !== undefined) props.onExpandToggle(current.id)
      }
      break
  }
}
