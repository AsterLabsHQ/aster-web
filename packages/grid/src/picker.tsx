import { useSyncExternalStore } from 'react'
import { useObservedRef, useRect, type WindowOffsets } from './window'
import {
  DateRangePicker,
  GridPickerAnchor,
  GridPicker,
  type GridTextEditorProps,
} from '@aster/ui'
import type {
  DateEditSession,
  EditEvent,
  PickerEditSession,
} from './edit-session'
import { isImeKeyEvent } from './edit-keys'
import { canClear } from './write'
import { useGridSearch } from './person-search'
import type {
  GridDatesConfig,
  GridColumnEdit,
  GridEditLabels,
  GridPerson,
} from './types'

type Props<Row> = Pick<
  GridTextEditorProps,
  'inputRef' | 'onEditorKey' | 'onFocusEditor' | 'onBlurEditor' | 'conflictHint'
> & {
  session: PickerEditSession | DateEditSession
  edit: GridColumnEdit<Row>
  labels: GridEditLabels | undefined
  dates: GridDatesConfig | undefined
  revealCell: (row: number, column: number) => void
  dispatch: (event: EditEvent) => void
  boundary: HTMLElement | null
  offsets: WindowOffsets
  rowStart: number
  horizontal: WindowOffsets
  columnStart: number | undefined
  hidden: boolean
}

function personId(person: GridPerson) {
  return person.memberId
}

export function Picker<Row>({
  session,
  edit,
  labels,
  dates,
  revealCell,
  dispatch,
  boundary,
  hidden,
  offsets,
  rowStart,
  horizontal,
  columnStart,
  inputRef,
  onEditorKey,
  onFocusEditor,
  onBlurEditor,
  conflictHint,
}: Props<Row>) {
  // A row or column divider can remain visible after the anchor is fully covered.
  const anchor = useObservedRef()
  const { height, width } = useRect(anchor.node)
  const behindHeader = useSyncExternalStore(
    offsets.subscribe,
    () => offsets.getSnapshot() >= rowStart + height,
  )
  const behindPinned = useSyncExternalStore(
    horizontal.subscribe,
    () =>
      columnStart !== undefined &&
      horizontal.getSnapshot() - columnStart >= width,
  )
  const results = useGridSearch(
    session.kind === 'dateRange' ? '' : session.query,
    edit.kind === 'person' ? edit.search : undefined,
    personId,
  )
  function handleClear() {
    dispatch({ type: 'clear' })
  }
  function handleQuery(query: string) {
    dispatch({ type: 'query', query })
  }
  function pickOption(id: string) {
    dispatch({ type: 'pick-option', id })
  }
  function pickPerson(person: GridPerson) {
    dispatch({ type: 'pick-person', person })
  }
  function reveal() {
    revealCell(session.rowIndex, session.columnIndex)
  }
  function changeDates(startText: string, endText: string, commit: boolean) {
    dispatch({ type: 'date-input', startText, endText, commit })
  }
  function exitDates(
    reason: 'enter' | 'escape' | 'tab' | 'shift-tab' | 'outside',
  ) {
    switch (reason) {
      case 'outside':
        onBlurEditor()
        break
      case 'escape':
        dispatch({ type: 'escape' })
        break
      case 'enter':
        dispatch({ type: 'enter', input: { key: 'Enter' }, composing: false })
        break
      case 'tab':
      case 'shift-tab':
        dispatch({ type: 'tab', shiftKey: reason === 'shift-tab' })
    }
  }
  const occluded = hidden || behindHeader || behindPinned || width === 0
  if (session.kind === 'dateRange') {
    if (!dates || edit.kind !== 'dateRange') throw Error('GRID_DATES_CONFIG')
    return (
      <>
        <GridPickerAnchor anchorRef={anchor.attach} />
        {anchor.node && boundary && (
          <DateRangePicker
            today={dates.today}
            calendar={dates.calendar}
            weekStartsOn={dates.weekStartsOn}
            locale={dates.locale}
            labels={dates.labels}
            anchor={anchor.node}
            boundary={boundary}
            hidden={occluded}
            label={session.header}
            single={edit.single}
            inputRef={inputRef}
            startText={session.startText}
            endText={session.endText}
            allowClear={canClear(edit)}
            placeholder={edit.placeholder}
            error={session.error}
            conflictHint={conflictHint}
            onChange={changeDates}
            onExit={exitDates}
            onReveal={reveal}
            onFocusEditor={onFocusEditor}
          />
        )}
      </>
    )
  }
  const common = {
    label: session.header,
    query: session.query,
    error: session.error,
    onClear: handleClear,
    onQuery: handleQuery,
    isImeKey: isImeKeyEvent,
    boundary,
    hidden: occluded,
    anchor: anchor.node,
    anchorRef: anchor.attach,
    inputRef,
    onEditorKey,
    onFocusEditor,
    onBlurEditor,
    conflictHint,
  }
  if (
    edit.kind === 'options' &&
    labels?.options &&
    (session.kind === 'options-single' || session.kind === 'options-multiple')
  ) {
    return (
      <GridPicker
        {...common}
        kind={edit.kind}
        labels={labels.options}
        multiple={edit.multiple === true}
        allowClear={canClear(edit)}
        items={edit.choices}
        selected={
          session.kind === 'options-multiple'
            ? session.draft
            : session.draft === null
              ? []
              : [session.draft]
        }
        onPick={pickOption}
      />
    )
  }
  if (
    edit.kind === 'person' &&
    labels?.person &&
    (session.kind === 'person-single' || session.kind === 'person-multiple')
  ) {
    return (
      <GridPicker
        {...common}
        kind={edit.kind}
        labels={labels.person}
        multiple={edit.multiple === true}
        allowClear={canClear(edit)}
        items={results.items}
        selected={
          session.kind === 'person-multiple'
            ? session.draft
            : session.draft === null
              ? []
              : [session.draft]
        }
        onPick={pickPerson}
        phase={results.phase}
      />
    )
  }
  throw new Error('GRID_PICKER_SESSION')
}
