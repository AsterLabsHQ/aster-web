import type { CalendarDate } from '@aster/ui'
import {
  clipBarsForLayout,
  shownBar,
  type LayoutBar,
  type Preview,
} from './bar-layout'
import type { RowBarsState } from './navigation'
import type { TimelineProps, TimelineRow } from './types'

// The bars that stand in a row, as far as the row is there.
export function getRowBarsState<Row>(
  props: TimelineProps<Row>,
  index: number,
  proposed: Preview['proposed'],
): RowBarsState<LayoutBar> {
  if (index < 0 || index >= props.rowCount) return { status: 'empty' }
  return barsState(
    props.getRow(index),
    props.rangeStart,
    props.rangeEnd,
    proposed,
  )
}

export function barsState(
  row: TimelineRow | undefined,
  rangeStart: CalendarDate,
  rangeEnd: CalendarDate,
  proposed: Preview['proposed'],
): RowBarsState<LayoutBar> {
  if (!row) return { status: 'unloaded' }
  if (row.kind === 'group') return { status: 'empty' }
  const shown = row.kind === 'lane' ? row.bars : row.bar && [row.bar]
  if (!shown) return { status: 'empty' }
  const bars = clipBarsForLayout(
    row.kind === 'lane'
      ? shown
      : shown.map((bar) => shownBar(bar, proposed, undefined)),
    rangeStart,
    rangeEnd,
  )
  return bars.length > 0 ? { status: 'bars', bars } : { status: 'empty' }
}
