import type { TimelineScale } from '@aster/timeline'
import type { CalendarDate, useListFocus, WorkCalendar } from '@aster/ui'
import type { ChartPeriod } from '../chart-period'
import type { ViewContext } from '../view-props'
import type { WorkloadItem } from './api'
import type { Lane } from './lanes'

export type PeopleChartContext = {
  readonly locale: ViewContext['locale']
  readonly today: CalendarDate
  readonly calendar: WorkCalendar
  readonly lanes: readonly Lane[]
  // One more than the lanes while others are still on the way.
  readonly rowCount: number
  // Another key starts at the top again.
  readonly resultKey: string
  readonly revision: number
  readonly scale: TimelineScale
  // Without one the chart shows the days around today.
  readonly period: ChartPeriod | undefined
  readonly shown: ChartPeriod
  readonly onChartChange: (
    change: Partial<{
      readonly scale: TimelineScale
      readonly period: ChartPeriod | undefined
    }>,
  ) => void
  // The rows up to this one are in view.
  readonly onReach: (row: number) => void
  readonly onOpen: (item: WorkloadItem) => void
  readonly focusRef: ReturnType<typeof useListFocus>['attach']
}
