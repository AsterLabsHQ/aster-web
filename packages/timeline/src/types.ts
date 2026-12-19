import type { GridEmbeddedConfig, GridProps } from '@aster/grid'
import type { CalendarDate, WorkCalendar } from '@aster/ui'
import type { OptionHue, WorkItemType } from '@aster/tokens'
import type { ReactNode } from 'react'
import type { TimelineScale, TimelineTick } from './scale'

export type TimelineMode = 'table' | 'split' | 'timeline'

export type TimelineBarOwner = {
  readonly memberId: string
  readonly name: string
  readonly agent?: boolean
}

export type TimelineBarNode = {
  readonly label: string
  readonly hue: OptionHue
}

export type TimelineBarDetail = {
  readonly typeFieldLabel: string
  readonly nodeFieldLabel?: string | undefined
  readonly countFieldLabel?: string | undefined
  readonly countText?: string | undefined
  readonly filterFieldLabel?: string | undefined
  readonly filterStateText?: string | undefined
  readonly ownerLabel: string
  readonly owner: TimelineBarOwner
  readonly estimateLabel: string
  readonly estimate: string
  readonly scheduleLabel: string
  readonly schedule: string
  readonly dependenciesLabel: string
  readonly dependencies: string
  readonly closeLabel: string
}

type TimelineBarNodeFields =
  | { readonly node?: undefined }
  | {
      readonly node: TimelineBarNode
      readonly detail: TimelineBarDetail & { readonly nodeFieldLabel: string }
    }

type TimelineBarCountFields =
  | { readonly trailingCount?: undefined }
  | {
      readonly trailingCount: number
      readonly detail: TimelineBarDetail & {
        readonly countFieldLabel: string
        readonly countText: string
      }
    }

type TimelineBarDimmedFields =
  | { readonly dimmed?: false | undefined }
  | {
      readonly dimmed: true
      readonly detail: TimelineBarDetail & {
        readonly filterFieldLabel: string
        readonly filterStateText: string
      }
    }

export type TimelineBar = {
  readonly id: string
  readonly title: string
  readonly start: CalendarDate
  readonly end: CalendarDate
  readonly type: WorkItemType
  readonly typeLabel: string
  readonly typeHue: OptionHue
  readonly milestone?: boolean | undefined
  readonly accessibleName: string
  readonly accessibleDescription: string
  readonly detail: TimelineBarDetail
} & TimelineBarNodeFields &
  TimelineBarCountFields &
  TimelineBarDimmedFields

export type TimelineLaneHeader = {
  readonly memberId: string
  readonly name: string
  readonly agent?: boolean | undefined
  readonly stats: readonly string[]
  readonly statsSummary: string
}

export type TimelineItemRow =
  | {
      readonly kind: 'item'
      readonly id: string
      readonly label: string
      readonly bar: TimelineBar
    }
  | {
      readonly kind: 'group'
      readonly id: string
      readonly label: string
    }

export type TimelineLaneRow = {
  readonly kind: 'lane'
  readonly id: string
  readonly header: TimelineLaneHeader
  readonly bars: readonly TimelineBar[]
}

export type TimelineRow = TimelineItemRow | TimelineLaneRow

export type TimelineSplitConfig = {
  readonly width: number
  readonly min: number
  readonly max: number
  readonly defaultWidth?: number | undefined
  readonly onWidthChange: (width: number) => void
  readonly resizeLabel: string
  readonly menuLabel: string
  readonly narrowLabel: string
  readonly widenLabel: string
  readonly resetLabel?: string | undefined
  readonly collapseLabel: string
  readonly restoreLabel: string
}

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown
  ? Omit<T, K>
  : never

export type TimelineGridConfig<Row> = DistributiveOmit<
  Extract<GridProps<Row>, { embedded: GridEmbeddedConfig }>,
  | 'rowCount'
  | 'embedded'
  | 'onRangeChange'
  | 'resultKey'
  | 'layoutRevision'
  | 'formatCount'
>

type TimelineBaseProps = {
  readonly label: string
  readonly scale: TimelineScale
  readonly rangeStart: CalendarDate
  readonly rangeEnd: CalendarDate
  readonly today: CalendarDate
  readonly calendar: WorkCalendar
  readonly rowCount: number
  readonly resultKey: string
  readonly layoutRevision: string | number
  readonly onRangeChange: (start: number, end: number) => void
  readonly formatUpperTick: (tick: TimelineTick) => string
  readonly formatLowerTick: (tick: TimelineTick) => string
  readonly formatCount: (count: number, capped: boolean) => string
  readonly formatClusterTitle: (count: number) => string
  readonly todayLabel: string
  readonly emptyText: string
  readonly split: TimelineSplitConfig
  readonly toolbar?: ReactNode
  readonly tabPanelValue?: string | undefined
}

export type TimelineItemProps<Row> = TimelineBaseProps & {
  readonly rowKind: 'item'
  readonly getRow: (index: number) => TimelineItemRow | undefined
} & (
    | {
        readonly mode: 'table' | 'split'
        readonly grid: TimelineGridConfig<Row>
      }
    | {
        readonly mode: 'timeline'
        readonly grid?: TimelineGridConfig<Row> | undefined
      }
  )

export type TimelineLaneProps = TimelineBaseProps & {
  readonly rowKind: 'lane'
  readonly mode: 'split' | 'timeline'
  readonly laneHeaderLabel: string
  readonly laneStatSeparator: string
  readonly laneDetailsLabel: string
  readonly laneDetailsCloseLabel: string
  readonly getRow: (index: number) => TimelineLaneRow | undefined
  readonly grid?: never
}

export type TimelineProps<Row = never> =
  TimelineItemProps<Row> | TimelineLaneProps
