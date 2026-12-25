import type { GridHorizontalLayout } from '@aster/grid'
import {
  TimelineHorizontalStrip,
  TimelineStripDivider,
  TimelineStripGroup,
  TimelineStripRow,
  TimelineStripSpacer,
} from '@aster/ui'
import { barWidthRef } from './bar-parts'
import type { TimelineMode } from './types'

type StripRef = (node: HTMLDivElement | null) => void

function TableStrip({
  layout,
  width,
  stripRef,
}: {
  layout: GridHorizontalLayout | null
  width: number
  stripRef: StripRef
}) {
  const { pinnedWidth = 0, scrollingWidth = 0 } = layout ?? {}
  return (
    <>
      {pinnedWidth > 0 && (
        <TimelineStripSpacer
          widthRef={barWidthRef(Math.min(pinnedWidth, width))}
        />
      )}
      <TimelineHorizontalStrip
        stripRef={stripRef}
        trackWidthRef={barWidthRef(Math.max(1, scrollingWidth))}
        testId="grid-horizontal-strip"
      />
    </>
  )
}

// The scrollbars of the table and of the chart, side by side.
export function BottomStrip({
  mode,
  width,
  paneWidth,
  canvasWidth,
  hasTable,
  tableLayout,
  tableRef,
  chartRef,
}: {
  mode: TimelineMode
  width: number
  // How much of the width stands beside the chart.
  paneWidth: number
  canvasWidth: number
  hasTable: boolean
  tableLayout: GridHorizontalLayout | null
  tableRef: StripRef
  chartRef: StripRef
}) {
  if (width <= 0) return null
  return (
    <TimelineStripRow widthRef={barWidthRef(width)}>
      {mode === 'table' && (
        <TableStrip layout={tableLayout} width={width} stripRef={tableRef} />
      )}
      {mode === 'split' && (
        <>
          {paneWidth > 0 &&
            (hasTable ? (
              <TimelineStripGroup widthRef={barWidthRef(paneWidth)}>
                <TableStrip
                  layout={tableLayout}
                  width={paneWidth}
                  stripRef={tableRef}
                />
              </TimelineStripGroup>
            ) : (
              <TimelineStripSpacer widthRef={barWidthRef(paneWidth)} />
            ))}
          <TimelineStripDivider />
        </>
      )}
      {mode !== 'table' && (
        <TimelineHorizontalStrip
          stripRef={chartRef}
          trackWidthRef={barWidthRef(Math.max(1, canvasWidth))}
          testId="timeline-horizontal-strip"
        />
      )}
    </TimelineStripRow>
  )
}
