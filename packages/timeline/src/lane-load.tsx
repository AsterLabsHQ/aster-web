import {
  TimelineLoadCell,
  TimelineLoadMark,
  TimelineLoadStrip,
} from '@aster/ui'
import { memo } from 'react'
import { positionRow, tickRect } from './bar-parts'
import type { Days } from './days'
import { loadCells, overloadMarks } from './load'
import type { TimelineLaneProps, TimelineLoad } from './types'

// A narrower cell, such as the rest of a week, has no room for its sum.
const roomForText = 28

// The work of a person against their time, below their bars.
export const LaneLoad = memo(function LaneLoad({
  load,
  start,
  height,
  ticks,
  span,
  dayWidth,
  rangeStart,
  rangeEnd,
  format,
}: Pick<TimelineLaneProps, 'rangeStart' | 'rangeEnd'> & {
  load: TimelineLoad
  start: number
  height: number
  ticks: Days['visibleLower']
  span: Days['visibleSpan']
  dayWidth: number
  format: NonNullable<TimelineLaneProps['formatLoad']>
}) {
  const marks = overloadMarks(load, { rangeStart, rangeEnd }, dayWidth).filter(
    ({ x, width }) => span !== null && x + width >= span.start && x <= span.end,
  )
  return (
    <TimelineLoadStrip ref={positionRow(start, height)}>
      {loadCells(load, ticks).map(({ key, x, width, planned, over }) => (
        <TimelineLoadCell key={key} ref={tickRect(x, width)} over={over}>
          {width >= roomForText && format(planned)}
        </TimelineLoadCell>
      ))}
      {marks.map(({ key, x, width }) => (
        <TimelineLoadMark key={key} ref={tickRect(x, width)} />
      ))}
    </TimelineLoadStrip>
  )
})
