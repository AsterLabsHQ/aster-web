import { TimelineGridColumn, TimelineNonWorkingColumn } from '@aster/ui'
import { tickRect } from './bar-parts'
import type { Days } from './days'

// The lines between the days, and the days off behind the bars.
export function DayColumns({
  ticks,
  spans,
}: {
  readonly ticks: Days['visibleLower']
  readonly spans: Days['visibleNonWorking']
}) {
  return (
    <>
      {ticks.map((tick) => (
        <TimelineGridColumn key={tick.key} ref={tickRect(tick.x, tick.width)} />
      ))}
      {spans.map((span) => (
        <TimelineNonWorkingColumn
          key={span.key}
          ref={tickRect(span.x, span.width)}
        />
      ))}
    </>
  )
}
