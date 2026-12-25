import {
  useEffectEvent,
  useLayoutEffect,
  useState,
  type KeyboardEvent,
} from 'react'
import type { CellCursor } from './cell-cursor'
import { isImeKeyEvent } from './edit-keys'
import { reduceEditSession } from './editing'
import type {
  EditEvent,
  EditTransition,
  GridEditSnapshot,
} from './edit-session'
import type { GridCommit } from './types'
import type { GridView, SurfaceProps } from './use-grid'

type FocusRequest = Extract<
  EditTransition['effects'][number],
  { kind: 'focus-editor' | 'focus-table' }
>

// Runs the edit session: `editing.ts` decides what happens, this does it.
export function useEditing<Row>({
  props,
  grid,
  snapshot,
  cursor: { goTo, reveal },
  commit,
  announce,
  onBegin,
}: {
  readonly props: SurfaceProps<Row>
  readonly grid: Pick<
    GridView<Row>,
    'editSession' | 'editingState' | 'setEditingState' | 'editorFocus' | 'root'
  >
  readonly snapshot: GridEditSnapshot<Row>
  readonly cursor: Pick<CellCursor<Row>, 'goTo' | 'reveal'>
  readonly commit: (batch: GridCommit, indices: Iterable<number>) => void
  readonly announce: (message: string) => void
  // The end of whatever else a person was doing with the cells.
  readonly onBegin: () => void
}) {
  const { editSession, editingState, setEditingState, editorFocus, root } = grid
  const { resultKey, layoutRevision } = props
  const [focusRequest, setFocusRequest] = useState<FocusRequest | null>(null)
  function apply(transition: EditTransition) {
    setEditingState({ session: transition.state, resultKey, layoutRevision })
    for (const effect of transition.effects) {
      switch (effect.kind) {
        case 'move-active':
          goTo(effect.rowIndex, effect.columnIndex)
          break
        case 'reveal':
          reveal(effect.rowIndex, effect.columnIndex)
          break
        case 'focus-editor':
          if (editSession.status === 'idle') announce('')
          setFocusRequest(effect)
          break
        case 'focus-table':
          setFocusRequest(effect)
          break
        case 'commit':
          announce('')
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
            announce(props.editDiscardedText(effect.header))
          break
      }
    }
  }

  function dispatch(event: EditEvent) {
    const transition = reduceEditSession(editSession, event, snapshot)
    if (transition.state.status === 'editing') {
      onBegin()
    }
    if (transition.state !== editSession || transition.effects.length > 0)
      apply(transition)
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
      snapshot,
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

  const followDisruption = useEffectEvent((transition: EditTransition) => {
    for (const effect of transition.effects) {
      if (effect.kind === 'move-active') {
        goTo(effect.rowIndex, effect.columnIndex)
        if (transition.state.status === 'editing' && transition.state.focused)
          editorFocus.focus()
      }
      if (effect.kind === 'focus-table') runFocus(effect)
      if (effect.kind === 'announce-discarded' && props.editDiscardedText)
        announce(props.editDiscardedText(effect.header))
    }
  })
  const { disruption } = editingState
  useLayoutEffect(() => {
    if (disruption) followDisruption(disruption)
  }, [disruption])

  function onEditorKey(event: KeyboardEvent<HTMLElement>, composing: boolean) {
    if (editSession.status !== 'editing') return
    reveal(editSession.rowIndex, editSession.columnIndex)
    if (isImeKeyEvent(event, composing)) {
      if (event.key === 'Tab') event.preventDefault()
      return
    }
    if (event.key === 'Tab') {
      event.preventDefault()
      dispatch({ type: 'tab', shiftKey: event.shiftKey })
    } else if (event.key === 'Enter' || event.key === 'Escape') {
      event.preventDefault()
      dispatch({
        type: event.key === 'Enter' ? 'enter' : 'escape',
        input: event,
        composing,
      })
    }
  }

  return {
    dispatch,
    onEditorKey,
    // After the pointer handler of the cell has published the new cursor.
    focusTable: () => {
      setFocusRequest({ kind: 'focus-table', origin: 'pointer' })
    },
  }
}
