import { GridTextEditor } from '@aster/ui'
import { useCallback, useState, type KeyboardEvent } from 'react'
import { need } from './columns'
import type { EditEvent, EditSession } from './edit-session'
import {
  setGridHeight,
  setPinnedStart,
  setRowY,
  setSpacerWidth,
} from './geometry'
import { Picker } from './picker'
import type { GridView, SurfaceProps } from './use-grid'

type Open = Extract<EditSession, { status: 'editing' }>

// The part of the page where a picker may stand: beside the pinned columns, below the header.
export function usePickerBoundary(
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

// The start of the column of an open editor. Without one, its cell is not on the page.
export function editorStart<Row>(
  { firstScrolling, horizontal, tracks }: GridView<Row>,
  { columnIndex, kind }: Open,
): { readonly start: number | undefined } | undefined {
  const scrolls = columnIndex >= firstScrolling
  const start = horizontal.view.items.find(
    (item) => item.index === columnIndex - firstScrolling,
  )?.start
  if (kind === 'text') return { start }
  const { edit } = need(tracks.at(columnIndex - 1)).definition
  return edit && (!scrolls || start !== undefined) ? { start } : undefined
}

// The retained cell can still be mounted beyond the visible (pre-overscan) range.
function isHidden<Row>(
  { firstScrolling, horizontal, view }: GridView<Row>,
  row: number,
  column: number,
) {
  const rows = view.range
  if (!rows || row < rows.startIndex || row > rows.endIndex) return true
  if (column < firstScrolling) return false
  const columns = horizontal.view.range
  const index = column - firstScrolling
  return !columns || index < columns.startIndex || index > columns.endIndex
}

// The editor in the active cell: a text field, or a picker for everything else.
export function CellEditor<Row>({
  props,
  grid,
  session,
  rowStart,
  columnStart,
  boundary,
  dispatch,
  reveal,
  onEditorKey,
}: {
  readonly props: Pick<
    SurfaceProps<Row>,
    'conflictHintText' | 'dates' | 'editLabels'
  >
  readonly grid: GridView<Row>
  readonly session: Open
  readonly rowStart: number
  readonly columnStart: number | undefined
  readonly boundary: HTMLDivElement | null
  readonly dispatch: (event: EditEvent) => void
  readonly reveal: (row: number, column: number) => void
  readonly onEditorKey: (
    event: KeyboardEvent<HTMLElement>,
    composing: boolean,
  ) => void
}) {
  const { rowIndex, columnIndex } = session
  const { attach: attachEditor } = grid.editorFocus
  const { edit, header } = need(grid.tracks.at(columnIndex - 1)).definition
  const conflictHint = session.underlyingChanged
    ? props.conflictHintText
    : undefined
  function onFocus() {
    dispatch({ type: 'focus-editor' })
  }
  function onBlur() {
    dispatch({ type: 'pointer-down-outside' })
  }
  if (session.kind === 'text')
    return (
      <GridTextEditor
        inputRef={attachEditor}
        label={header}
        value={session.draft}
        placeholder={session.placeholder}
        error={session.error}
        conflictHint={conflictHint}
        onValueChange={(value, composing) => {
          dispatch({ type: 'change', value, composing })
        }}
        onEditorKey={onEditorKey}
        onFocusEditor={onFocus}
        onBlurEditor={onBlur}
      />
    )
  if (!edit) return null
  return (
    <Picker
      session={session}
      edit={edit}
      labels={props.editLabels}
      dates={props.dates}
      revealCell={reveal}
      dispatch={dispatch}
      boundary={boundary}
      offsets={grid.offsets}
      rowStart={rowStart}
      horizontal={grid.horizontal.offsets}
      columnStart={columnStart}
      hidden={isHidden(grid, rowIndex, columnIndex)}
      inputRef={attachEditor}
      conflictHint={conflictHint}
      onEditorKey={onEditorKey}
      onFocusEditor={onFocus}
      onBlurEditor={onBlur}
    />
  )
}
