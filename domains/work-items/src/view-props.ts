import type { TimelineScale } from '@aster/timeline'
import type { useListFocus } from '@aster/ui'
import type { WorkItemBoard, WorkItemsSource } from './types'
import type { Saves } from './use-saves'
import type { ChartPeriod } from './chart-period'

// How a person looks at the Gantt chart. It stays when the view changes.
export type ChartLook = {
  readonly scale: TimelineScale
  // Without one the chart reaches from the past into the future.
  readonly period: ChartPeriod | undefined
  readonly barColor: 'type' | 'status'
}

export type ViewContext = Omit<
  WorkItemsSource,
  'view' | 'onViewChange' | 'busy' | 'board' | 'detail' | 'onOpen' | 'onChange'
> & {
  readonly saves: Saves
  readonly opened: string | undefined
  readonly onOpen: (id: string) => void
  readonly focusRef: ReturnType<typeof useListFocus>['attach']
  readonly chart: ChartLook
  readonly onChartChange: (change: Partial<ChartLook>) => void
}

export type ViewProps = { readonly context: ViewContext }
export type BoardContext = ViewContext & { readonly board: WorkItemBoard }
