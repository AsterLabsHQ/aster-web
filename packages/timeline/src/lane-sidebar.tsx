import type { WindowItem } from '@aster/grid'
import { TimelineLaneSidebar, type TimelineLaneDisclosure } from '@aster/ui'
import type { Ref } from 'react'
import { LaneHeader } from './lane-row'
import { laneRowHeight } from './packing'
import type { TimelineLaneRow, TimelineProps } from './types'
import type { useChart } from './use-chart'

type Chart = ReturnType<typeof useChart>

function buildLaneDisclosure(
  laneRow: TimelineLaneRow | undefined,
  buttonLabel: string,
  closeLabel: string,
): TimelineLaneDisclosure | undefined {
  if (laneRow === undefined) return undefined
  return {
    buttonLabel,
    name: laneRow.header.name,
    statsSummary: laneRow.header.statsSummary,
    closeLabel,
  }
}

// The names beside the lanes of the chart.
export function LaneSidebar({
  chart,
  items,
  rows,
  activeRow,
  activeLane,
  lane,
  canvasRef,
}: {
  readonly chart: Pick<
    Extract<TimelineProps, { rowKind: 'lane' }>,
    | 'laneHeaderLabel'
    | 'laneStatSeparator'
    | 'laneDetailsLabel'
    | 'laneDetailsCloseLabel'
  >
  readonly items: readonly WindowItem[]
  readonly rows: Chart['mountedRows']
  readonly activeRow: number
  readonly activeLane: TimelineLaneRow | undefined
  readonly lane: Chart['measures']['lane']
  readonly canvasRef: Ref<HTMLDivElement>
}) {
  return (
    <TimelineLaneSidebar
      headerLabel={chart.laneHeaderLabel}
      activeLaneDisclosure={buildLaneDisclosure(
        activeLane,
        chart.laneDetailsLabel,
        chart.laneDetailsCloseLabel,
      )}
      canvasRef={canvasRef}
    >
      {items.map(({ index, start }) => {
        const row = rows.get(index)
        const layout = row?.kind === 'lane' ? row : undefined
        return (
          <LaneHeader
            key={index}
            index={index}
            start={start}
            layout={layout}
            active={index === activeRow}
            height={layout?.height ?? laneRowHeight(1, lane)}
            laneStatSeparator={chart.laneStatSeparator}
          />
        )
      })}
    </TimelineLaneSidebar>
  )
}
