import type {
  GridEditingProps,
  GridDatesConfig,
  GridCommonProps,
} from '@aster/grid'
import type { SearchSignal, CalendarDate, WorkCalendar } from '@aster/ui'
import type { OptionHue, WorkItemType } from '@aster/tokens'
import type { ReactNode } from 'react'
import type { TimelineScale, TimelineTick } from './scale'

export type TimelineMode = 'table' | 'split' | 'timeline'

export type TimelineScheduleChange = {
  // Or the id of the row, for the first dates of its item.
  readonly barId: string
  readonly part: 'bar' | 'start' | 'end'
  readonly start: CalendarDate
  readonly end: CalendarDate
}

export type TimelineLinkChange =
  | {
      readonly type: 'add'
      readonly from: string
      readonly to: string
      readonly kind: TimelineDependencyKind
    }
  | {
      readonly type: 'change'
      readonly dependencyId: string
      readonly kind: TimelineDependencyKind
    }
  | { readonly type: 'remove'; readonly dependencyId: string }

export type TimelineLinkCandidate = {
  readonly barId: string
  readonly title: string
  readonly typeLabel: string
  readonly typeHue: OptionHue
  readonly disabledReason?: string | undefined
}

export type TimelineLinkingLabels = {
  readonly addLabel: string
  readonly kindLabel: string
  readonly searchLabel: string
  readonly searchingText: string
  readonly searchErrorText: string
  readonly noResultsText: string
  readonly actionsLabel: string
  readonly removeLabel: string
}

export type TimelineLinking = {
  readonly kinds: readonly {
    readonly kind: TimelineDependencyKind
    readonly label: string
  }[]
  readonly onChange: (change: TimelineLinkChange) => void
  readonly search: (
    barId: string,
    side: 'predecessor' | 'successor',
    query: string,
    signal: SearchSignal,
  ) => Promise<readonly TimelineLinkCandidate[]>
  readonly formatDraft: (
    from: string,
    to: string | undefined,
    kind: TimelineDependencyKind,
  ) => string
  readonly labels: TimelineLinkingLabels
}

export type TimelineProposedBar = {
  readonly barId: string
  readonly row?: number | undefined
  readonly start: CalendarDate
  readonly end: CalendarDate
  readonly title: string
  readonly fromText: string
  readonly toText: string
  readonly reasonText?: string | undefined
}

export type TimelineProposal = {
  readonly change: TimelineScheduleChange | TimelineLinkChange
  readonly status: 'loading' | 'review' | 'applying' | 'failed'
  readonly statusText: string
  readonly bars: readonly TimelineProposedBar[]
}

export type TimelineSchedulingLabels = {
  readonly editDatesLabel: string
  readonly changesLabel: string
  readonly cancelLabel: string
  readonly applyLabel: string
  readonly regionLabel: string
  readonly closeLabel: string
}

export type TimelineScheduling = {
  readonly links?: TimelineLinking | undefined
  readonly proposal?: TimelineProposal | undefined
  readonly onChange: (change: TimelineScheduleChange) => void
  readonly onApply: () => void
  readonly onCancel: () => void
  readonly formatDraft: (start: CalendarDate, end: CalendarDate) => string
  readonly labels: TimelineSchedulingLabels
  readonly dates: TimelineGridDatesConfig
}

export type TimelineBarOwner =
  | {
      readonly memberId: string
      readonly name: string
      readonly src?: string | undefined
      readonly agent?: boolean | undefined
    }
  // Nobody owns the item. The name says so.
  | {
      readonly memberId?: undefined
      readonly name: string
      readonly src?: undefined
      readonly agent?: undefined
    }

export type TimelineBarNode = {
  readonly label: string
  readonly hue: OptionHue
}

export type TimelineDependencyKind =
  'finish-to-start' | 'finish-to-finish' | 'start-to-finish'

export type TimelineEndpoint =
  | {
      readonly barId: string
      readonly row: number
      readonly start: CalendarDate
      readonly end: CalendarDate
      readonly milestone?: boolean | undefined
    }
  | { readonly barId: string; readonly row?: undefined }

export type TimelineDependency = {
  readonly id: string
  readonly editable?: boolean | undefined
  readonly proposed?: boolean | undefined
  readonly kind: TimelineDependencyKind
  readonly from: TimelineEndpoint
  readonly to: TimelineEndpoint
  readonly violated: boolean
  readonly critical: boolean
}

export type TimelineBarLink = {
  readonly dependencyId: string
  readonly kind: TimelineDependencyKind
  readonly editable?: boolean | undefined
  readonly title: string
  readonly relationText: string
  readonly violatedText?: string | undefined
  readonly target?: { readonly barId: string; readonly row: number } | undefined
}

type TimelineBarLinks = {
  readonly predecessorsLabel: string
  readonly predecessors: readonly TimelineBarLink[]
  readonly successorsLabel: string
  readonly successors: readonly TimelineBarLink[]
  readonly emptyText: string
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
  // Left out when the caller does not know the dependencies.
  readonly links?: TimelineBarLinks | undefined
  readonly criticalLabel?: string | undefined
  readonly criticalText?: string | undefined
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
  // One of the types with a symbol. Else the bar has the color of `typeHue`.
  readonly type?: WorkItemType | undefined
  readonly typeLabel: string
  readonly typeHue: OptionHue
  // Fills the bar. Its card names the field that the color stands for, also when it is empty.
  readonly color?:
    | {
        readonly hue: OptionHue | undefined
        readonly field?:
          { readonly name: string; readonly value: string } | undefined
      }
    | undefined
  readonly milestone?: boolean | undefined
  readonly critical?: boolean | undefined
  readonly editable?: boolean | undefined
  readonly accessibleName: string
  readonly accessibleDescription: string
  readonly detail: TimelineBarDetail
} & TimelineBarNodeFields &
  TimelineBarCountFields &
  TimelineBarDimmedFields

export type TimelineLaneHeader = {
  readonly memberId: string
  readonly name: string
  readonly src?: string | undefined
  readonly agent?: boolean | undefined
  readonly stats: readonly string[]
  readonly statsSummary: string
}

export type TimelineItemRow =
  | {
      readonly kind: 'item'
      readonly id: string
      readonly label: string
      // Left out when the item has no dates. The row stays and shows no bar.
      readonly bar?: TimelineBar | undefined
      // Lets a person give an item without a bar its first dates. The change then has the
      // id of the row.
      readonly unscheduled?: { readonly accessibleName: string } | undefined
    }
  | {
      readonly kind: 'group'
      readonly id: string
      readonly label: string
    }

// The planned work of each day from `start` on, and how much of it fits into the day.
export type TimelineLoad = {
  readonly start: CalendarDate
  readonly planned: readonly number[]
  readonly available: readonly number[]
}

export type TimelineLaneRow = {
  readonly kind: 'lane'
  readonly id: string
  readonly header: TimelineLaneHeader
  readonly bars: readonly TimelineBar[]
  // Needs `formatLoad` of the chart.
  readonly load?: TimelineLoad | undefined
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

export type TimelineGridDatesConfig = Omit<
  GridDatesConfig,
  'today' | 'calendar'
>
export type TimelineGridConfig<Row> = Omit<
  GridCommonProps<Row>,
  'columns' | 'rowCount' | 'formatCount' | 'opened' | 'focusRef'
> &
  GridEditingProps<Row, TimelineGridDatesConfig>

type TimelineBaseProps = {
  // Takes the height of its parent, not a fixed one.
  readonly fill?: boolean | undefined
  // Shows today first, and again in another range. Else the range starts at its first day.
  readonly startAtToday?: boolean | undefined
  readonly label: string
  readonly scale: TimelineScale
  // Names a range whose ends follow the scale. While the name stays, the chart goes on
  // around the same days. Without it, other dates are another range.
  readonly rangeId?: string | undefined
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
  // Moves the range to today when it lies outside. Without it the button is off there.
  readonly onShowToday?: (() => void) | undefined
  readonly emptyText: string
  readonly split: TimelineSplitConfig
  readonly toolbar?: ReactNode
  readonly tabPanelValue?: string | undefined
  // Opens an item from its bar: the row of an item, or the bar of a lane.
  // Without it a press shows the card.
  readonly onOpen?: ((id: string) => void) | undefined
  // The part that takes the focus back when the opened item closes.
  readonly focusRef?: GridCommonProps<never>['focusRef']
}

export type TimelineItemProps<Row> = TimelineBaseProps &
  Pick<GridCommonProps<Row>, 'opened'> & {
    readonly rowKind: 'item'
    readonly dependencies?: readonly TimelineDependency[] | undefined
    readonly scheduling?: TimelineScheduling | undefined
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
  readonly dependencies?: never
  readonly scheduling?: never
  readonly mode: 'split' | 'timeline'
  readonly laneHeaderLabel: string
  readonly laneStatSeparator: string
  readonly laneDetailsLabel: string
  readonly laneDetailsCloseLabel: string
  // Keeps room at the bottom of every lane for the sum of each step of the scale.
  // `statsSummary` has to say it as well, because the drawing is not read out.
  readonly formatLoad?: ((planned: number) => string) | undefined
  readonly getRow: (index: number) => TimelineLaneRow | undefined
  readonly grid?: never
}

export type TimelineProps<Row = never> =
  TimelineItemProps<Row> | TimelineLaneProps
