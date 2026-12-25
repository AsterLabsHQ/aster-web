import { historyKey } from '@aster/grid'
import type { KeyboardEvent } from 'react'
import type { useLinkSession } from './link-session'
import type { createMoves } from './moves'
import { navigateTimeline } from './navigation'
import { getRowBarsState } from './row-bars'
import type { useScheduleEditing } from './schedule-editing'
import type { ScheduleSession } from './schedule-session'
import type { TimelineProps } from './types'
import type { useChart } from './use-chart'

type Chart = ReturnType<typeof useChart>

// What a key does in the chart. A drag or a new link takes the keys while it lasts.
export function pressChartKey<Row>(
  event: KeyboardEvent<HTMLElement>,
  {
    chart,
    proposed,
    cursor,
    rows,
    activeBar,
    session,
    linking,
    editing,
    moves,
    openRow,
    showDetails,
    closeCard,
  }: Pick<Chart, 'proposed' | 'cursor' | 'rows' | 'activeBar'> & {
    readonly chart: TimelineProps<Row>
    readonly session: ScheduleSession
    readonly linking: Pick<
      ReturnType<typeof useLinkSession>,
      'session' | 'cancel'
    >
    readonly editing: Pick<
      ReturnType<typeof useScheduleEditing>,
      'editableId' | 'pick' | 'pickEmpty'
    >
    readonly moves: ReturnType<typeof createMoves>
    readonly openRow: (id: string) => void
    readonly showDetails: () => void
    readonly closeCard: () => void
  },
) {
  const { rowCount, rowKind, scheduling, onOpen: openItem } = chart
  const proposal = scheduling?.proposal
  if (event.target !== event.currentTarget) return
  if (linking.session.read()) {
    if (event.key === 'Escape') {
      event.preventDefault()
      linking.cancel()
    }
    return
  }
  if (session.read().drag) {
    if (event.key === 'Escape') {
      event.preventDefault()
      session.send({ type: 'cancel' })
    }
    return
  }
  if (event.key === 'Escape' && proposal && proposal.status !== 'applying') {
    event.preventDefault()
    scheduling.onCancel()
    return
  }
  const step = historyKey(event)
  const grid = chart.rowKind === 'item' ? chart.grid : undefined
  if (step && grid?.onCommit) {
    event.preventDefault()
    if (step === 'undo') grid.onUndo()
    else grid.onRedo()
    return
  }
  if (event.key === 'F2' && editing.editableId !== undefined) {
    event.preventDefault()
    if (activeBar) editing.pick(cursor.row, activeBar, true)
    else editing.pickEmpty(cursor.row, editing.editableId, undefined)
    return
  }
  const { range } = rows.view
  const action = navigateTimeline(
    event,
    cursor.row,
    activeBar?.id,
    rowCount,
    range === null ? 0 : range.endIndex - range.startIndex + 1,
    (row) => getRowBarsState(chart, row, proposed),
  )
  if (action === undefined) return
  event.preventDefault()
  if (action === 'close') {
    if (cursor.pending) moves.giveUp(cursor.pending)
    closeCard()
  } else if (action === 'open' && openItem) {
    if (activeBar) moves.revealBar(cursor.row, activeBar)
    const id =
      rowKind === 'lane'
        ? activeBar?.id
        : moves.hasRow(cursor.row)
          ? chart.getRow(cursor.row)?.id
          : undefined
    if (id !== undefined) openRow(id)
  } else if (action === 'open' || action === 'details') showDetails()
  else if (action.kind === 'pending') moves.waitFor(action)
  else moves.goTo(action.row, action.barId)
}
