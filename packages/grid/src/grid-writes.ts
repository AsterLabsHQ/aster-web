import { createSearch, useGridClipboard, type useGridFocus } from '@aster/ui'
import { useLayoutEffect, useState, type KeyboardEvent } from 'react'
import {
  clearCells,
  fillCells,
  pasteWindow,
  sameSelection,
  type Bounds,
} from './bulk'
import type { copyCells } from './clipboard'
import type { GridEditSnapshot } from './edit-session'
import { historyKey } from './history'
import type { Cell } from './navigation'
import { planPaste, resolvePeople, type ClipboardInput } from './paste'
import { parsePaste } from './paste-job'
import { afterPause } from './paste-status'
import { corner, type RangeSource, type CellRange } from './range'
import type { GridCommit, GridSkippedCell, GridProps } from './types'
import { write, type Proposal } from './write'

function startPaste() {
  const { signal, abort } = createSearch()
  let stop: (() => void) | undefined
  return {
    signal,
    delay(show: () => void) {
      stop = afterPause(show)
    },
    finish(canceled: boolean) {
      stop?.()
      if (canceled) abort()
    },
  }
}

type PasteLatest<Row> = {
  source: RangeSource<Row>
  apply: (
    origin: GridCommit['origin'],
    proposals: readonly Proposal[],
    outside?: number,
    changed?: readonly GridSkippedCell[],
  ) => void
  select: (bounds: Bounds) => void
  anchor: Cell
  current: () => CellRange | undefined
  onSkip: GridProps<Row>['onSkip']
}

function createPasteSession<Row>(
  initial: PasteLatest<Row>,
  setResolving: (value: boolean) => void,
) {
  let pending: ReturnType<typeof startPaste> | undefined
  let latest = initial
  return {
    bind(next: PasteLatest<Row>) {
      latest = next
    },
    read: () => latest,
    active: (task: ReturnType<typeof startPaste>) => pending === task,
    begin() {
      pending = startPaste()
      return pending
    },
    cancel: (completed?: ReturnType<typeof startPaste>) => {
      const task = completed ?? pending
      if (!task || task !== pending) return false
      pending = undefined
      task.finish(!completed)
      setResolving(false)
      return true
    },
  }
}

async function runPaste<Row>(
  input: ClipboardInput,
  session: ReturnType<typeof createPasteSession<Row>>,
  source: RangeSource<Row>,
  anchor: Cell,
  current: () => CellRange | undefined,
  dates: GridEditSnapshot<Row>['dates'],
  setResolving: (value: boolean) => void,
) {
  session.cancel()
  if (!corner(source, anchor)) return
  const range = current()
  const { captured, captureValues } = pasteWindow(
    source,
    range?.top ?? anchor.row,
    range?.left ?? anchor.column,
  )
  const recheck = captureValues()
  const task = session.begin()
  try {
    const doc = await parsePaste(input, task.signal).catch(() => undefined)
    if (!session.active(task)) return
    if (!doc) {
      session.read().onSkip?.({
        origin: 'paste',
        cells: [],
        outside: 0,
        unreadable: true,
      })
      return
    }
    const plan = planPaste(captured, anchor, range, doc, dates)
    if (!plan) return
    if (plan.resolvers.size)
      task.delay(() => {
        setResolving(true)
      })
    const people = await resolvePeople(plan.resolvers, task.signal)
    if (task.signal.aborted) return
    const latest = session.read()
    const { proposals, changed, moved } = recheck(
      latest.source,
      plan.proposals(people),
    )
    const selectPasted =
      !moved &&
      sameSelection(
        captured,
        anchor,
        range,
        latest.source,
        latest.anchor,
        latest.current(),
      )
    latest.apply('paste', proposals, plan.outside, changed)
    if (selectPasted) latest.select(plan)
  } finally {
    session.cancel(task)
  }
}

export function useGridWrites<Row>(
  props: Pick<GridProps<Row>, 'onSkip' | 'onUndo' | 'onRedo'>,
  root: ReturnType<typeof useGridFocus>,
  snapshot: GridEditSnapshot<Row>,
  source: RangeSource<Row>,
  anchor: Cell,
  current: () => CellRange | undefined,
  copy: (cut: boolean) => ReturnType<typeof copyCells>,
  select: (bounds: Bounds) => void,
  commit: (batch: GridCommit, indices: Iterable<number>) => void,
) {
  const [resolving, setResolving] = useState(false)
  function apply(
    origin: GridCommit['origin'],
    proposals: readonly Proposal[],
    outside = 0,
    changed: readonly GridSkippedCell[] = [],
  ) {
    const { cells, skipped } = write(snapshot, proposals)
    const [first, ...rest] = cells
    if (first)
      commit(
        { origin, cells: [first, ...rest] },
        new Set(proposals.map((p) => p.rowIndex)),
      )
    if (skipped.length || outside || changed.length)
      props.onSkip?.({
        origin,
        cells: [...skipped, ...changed],
        outside,
        unreadable: false,
      })
  }
  const [session] = useState(() =>
    createPasteSession(
      {
        source,
        apply,
        select,
        anchor,
        current,
        onSkip: props.onSkip,
      },
      setResolving,
    ),
  )
  const { cancel } = session
  useLayoutEffect(() => {
    session.bind({
      source,
      apply,
      select,
      anchor,
      current,
      onSkip: props.onSkip,
    })
  })
  useLayoutEffect(
    () => () => {
      cancel()
    },
    [source.resultKey, snapshot.enabled, cancel],
  )
  function paste(input: ClipboardInput) {
    return runPaste(
      input,
      session,
      source,
      anchor,
      current,
      snapshot.dates,
      setResolving,
    )
  }
  function clear(origin: 'cut' | 'clear') {
    cancel()
    apply(origin, clearCells(source, anchor, current()))
  }
  function fill(range: CellRange, extended?: CellRange) {
    cancel()
    apply('fill', fillCells(source, range, extended))
    if (extended) select(extended)
  }
  function key(event: KeyboardEvent) {
    if (!snapshot.enabled || event.altKey) return false
    const name = event.key.toLowerCase()
    if (name === 'escape' && cancel()) return true
    const step = historyKey(event)
    if (step) {
      cancel()
      if (step === 'undo') props.onUndo?.()
      else props.onRedo?.()
    } else if (event.ctrlKey || event.metaKey) {
      if (name !== 'd' || event.shiftKey) return false
      const range = current()
      if (range) fill(range)
    } else if (
      !event.shiftKey &&
      (name === 'backspace' || name === 'delete') &&
      corner(source, anchor)
    )
      clear('clear')
    else return false
    return true
  }
  useGridClipboard(root.node, {
    copy,
    cut: snapshot.enabled
      ? () => {
          clear('cut')
        }
      : undefined,
    paste: snapshot.enabled
      ? (input) => {
          void paste(input)
        }
      : undefined,
  })
  function dismiss() {
    cancel()
    root.focus()
  }
  return { key, cancel, fill, dismiss, resolving }
}
