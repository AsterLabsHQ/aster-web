import { useSyncExternalStore } from 'react'
import { useObservedRef, useRect, type WindowOffsets } from './window'
import { GridPicker, type GridTextEditorProps } from '@aster/ui'
import {
  type EditEvent,
  type PickerEditSession,
  isImeKeyEvent,
} from './editing'
import { usePersonSearch } from './person-search'
import type { GridColumnEdit, GridEditLabels, GridPerson } from './types'

type Props<Row> = Pick<
  GridTextEditorProps,
  'inputRef' | 'onEditorKey' | 'onFocusEditor' | 'onBlurEditor' | 'conflictHint'
> & {
  session: PickerEditSession
  edit: GridColumnEdit<Row>
  labels: GridEditLabels
  dispatch: (event: EditEvent) => void
  boundary: HTMLElement | null
  offsets: WindowOffsets
  rowStart: number
  coveredWidth: number
  hidden: boolean
}

export function Picker<Row>({
  session,
  edit,
  labels,
  dispatch,
  boundary,
  hidden,
  offsets,
  rowStart,
  coveredWidth,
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
  const results = usePersonSearch(
    session.query,
    edit.kind === 'person' ? edit.search : undefined,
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
  const common = {
    label: session.header,
    query: session.query,
    error: session.error,
    onClear: handleClear,
    onQuery: handleQuery,
    isImeKey: isImeKeyEvent,
    boundary,
    hidden: hidden || behindHeader || coveredWidth >= width,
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
    labels.options &&
    (session.kind === 'options-single' || session.kind === 'options-multiple')
  ) {
    return (
      <GridPicker
        {...common}
        kind={edit.kind}
        labels={labels.options}
        multiple={edit.multiple === true}
        allowClear={edit.allowClear === true}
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
    labels.person &&
    (session.kind === 'person-single' || session.kind === 'person-multiple')
  ) {
    return (
      <GridPicker
        {...common}
        kind={edit.kind}
        labels={labels.person}
        multiple={edit.multiple === true}
        allowClear={edit.allowClear === true}
        items={results.people}
        selected={
          session.kind === 'person-multiple'
            ? session.draft
            : session.draft === null
              ? []
              : [session.draft]
        }
        onPick={pickPerson}
        statusText={
          results.phase === 'searching'
            ? labels.person.searchingText
            : results.phase === 'failed'
              ? labels.person.searchErrorText
              : undefined
        }
      />
    )
  }
  throw new Error('GRID_PICKER_SESSION')
}
