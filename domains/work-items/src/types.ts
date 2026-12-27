import type { ComposerMessage, MentionCandidate } from '@aster/editor'
import type { BoardList, BoardMove, BoardTargets } from '@aster/board'
import type { DisplayRow, GridOptionChoice, GridSelection } from '@aster/grid'
import type { FlowEdge, FlowNode } from '@aster/node-flow'
import type { NumberFormat } from '@aster/platform'
import type { TimelineScale } from '@aster/timeline'
import type {
  ActivityComment,
  CommentReaction,
  ActivityChange,
  ActivityGroup,
  ActivityFeed,
  CalendarDate,
  FormDialogProps,
  SearchSignal,
  TypeIcon,
  WorkCalendar,
} from '@aster/ui'
import type { PersonChoice, ViewField, ViewQuery } from '@aster/view-query'
import type { ComponentProps, ReactNode } from 'react'
import type { ViewSchedule } from './records/view-types'
import type { RecordPlacement } from './record/api'
import type { RecordFile } from './files/api'
import type { SprintChoice } from './sprints/choices'

export type WorkItemType = ComponentProps<typeof TypeIcon>['type']

// What a field holds. An empty field has no value at all.
export type WorkItemValue =
  // Also numbers, as exact decimals.
  | { readonly kind: 'text'; readonly text: string }
  // The ids of options or people, in their order.
  | { readonly kind: 'ids'; readonly ids: readonly string[] }
  // A field with one date has only a start.
  | {
      readonly kind: 'dates'
      readonly start?: CalendarDate | undefined
      readonly end?: CalendarDate | undefined
    }
  | { readonly kind: 'flag'; readonly on: boolean }
  // The ids of files, in their order. While a form is open, `added` has the ones that
  // it sent, and `unsent` says that some are still on their way or failed.
  | {
      readonly kind: 'files'
      readonly ids: readonly string[]
      readonly added?: readonly string[]
      readonly unsent?: true
    }

export type WorkItemFieldType =
  | {
      readonly kind: 'text'
      // `formatted` holds Markdown.
      readonly format: 'line' | 'paragraphs' | 'formatted' | 'link'
      // How many characters fit.
      readonly most?: number | undefined
    }
  | {
      readonly kind: 'number'
      readonly unit?: 'hours' | 'percent' | undefined
      readonly numberFormat?: NumberFormat
    }
  | {
      readonly kind: 'options'
      readonly multiple: boolean
      readonly options: readonly GridOptionChoice[]
    }
  // Free words. The ids of its value are the words.
  | { readonly kind: 'tags' }
  | { readonly kind: 'person'; readonly multiple: boolean }
  | { readonly kind: 'date' }
  // `open`: one of the two days is enough.
  | { readonly kind: 'dateRange'; readonly open?: boolean | undefined }
  | { readonly kind: 'flag' }
  | { readonly kind: 'files' }

// One file more or less, whatever else the field has by then.
export type FileChange = {
  readonly field: string
  readonly change: 'add' | 'remove'
  readonly id: string
}

export type WorkItemField = {
  readonly id: string
  readonly name: string
  readonly type: WorkItemFieldType
  readonly required?: boolean | undefined
  // The server computes it, or this person may not change it.
  readonly readOnly?: boolean | undefined
}

export type WorkItem = {
  readonly id: string
  readonly key: string
  readonly type: WorkItemType
  readonly title: string
  readonly status: string
  readonly frozen?: boolean
  readonly terminated?: boolean
  readonly values: ReadonlyMap<string, WorkItemValue>
  // This person may not change it.
  readonly readOnly?: boolean | undefined
}

export type WorkItemChange = {
  readonly id: string
  readonly patch: {
    readonly title?: string
    readonly status?: string
    // The status whose step asks for the values. Without it they are fields of the item.
    readonly from?: string
    // Only the fields that change. `undefined` clears one.
    readonly values?: ReadonlyMap<string, WorkItemValue | undefined>
    readonly files?: FileChange
  }
}

// What a person fills in before an item gets a status.
export type WorkItemStepForm = {
  // The status that the step leaves.
  readonly from: string
  readonly name: string
  readonly fields: readonly WorkItemField[]
  // What the item has already.
  readonly values: WorkItem['values']
}

export type WorkItemStatus = GridOptionChoice & {
  readonly done: boolean
  readonly form?: WorkItemStepForm | undefined
}

export type WorkItemPeople = {
  readonly me: string
  readonly find: (id: string) => PersonChoice | undefined
  readonly search: (
    query: string,
    signal: SearchSignal,
  ) => Promise<readonly PersonChoice[]>
  // Finds the people that a pasted cell names. An unclear name is left out.
  readonly resolve: (
    names: readonly string[],
    signal: SearchSignal,
  ) => Promise<ReadonlyMap<string, PersonChoice>>
}

type FieldAbilities = Pick<ViewField, 'filterable' | 'sortable' | 'groupable'>

export type WorkItemSchema = {
  readonly statuses: readonly WorkItemStatus[]
  // The fields of the type, in its order.
  readonly fields: readonly WorkItemField[]
  // The fields that the views know by their part. A type can do without each of them.
  readonly roles: {
    readonly owner?: string | undefined
    readonly schedule?: string | undefined
    readonly estimate?: string | undefined
    readonly priority?: string | undefined
  }
  // The other fields that a card on the board shows.
  readonly card: readonly string[]
  // What the type is called.
  readonly kind: string
  // The sprints that can hold its items. Without them a query does not name sprints.
  readonly sprints?: readonly SprintChoice[] | undefined
  // What the server can do with a field of a query. Without it, all that its kind allows.
  readonly abilities?: ((id: string) => FieldAbilities) | undefined
  readonly people: WorkItemPeople
}

// The answer to one query, in the order of the server. The table and the Gantt chart share it.
export type WorkItemRows = {
  readonly sorted?: boolean
  readonly onRank?:
    | ((selection: GridSelection, placement: RecordPlacement) => Promise<void>)
    | undefined
  readonly key: string
  readonly revision: string | number
  readonly rowCount: number
  readonly itemCount: number
  readonly row: (index: number) => DisplayRow<WorkItem> | undefined
  // The place of the item in the answer, from 1. The rows of groups do not count.
  readonly position: (index: number) => number
  readonly ids: (
    start: number,
    end: number,
    signal: SearchSignal,
  ) => Promise<readonly string[]>
  readonly locate: (id: string) => number | undefined
  readonly onRangeChange: (start: number, end: number) => void
  readonly onGroupToggle: (id: string) => void
}

export type WorkItemGroup = {
  readonly id: string
  readonly value?: string | undefined
  readonly hue?: WorkItemStatus['hue'] | undefined
  readonly addable?: boolean
  // The items in it have no value in the field.
  readonly blank: boolean
  readonly title: string
  readonly count: number
  // More items than this are too many for a column.
  readonly limit?: number | undefined
}

export type WorkItemBoard = {
  readonly key: string
  readonly revision?: string | number
  readonly itemCount?: number
  readonly sorted?: boolean
  readonly readOnly?: boolean
  readonly selectionLimit?: { readonly count: number; readonly reason: string }
  readonly addsCard?: (
    id: string,
    destination: BoardList,
    source: BoardList,
  ) => boolean
  readonly field: string
  readonly laneField?: string | undefined
  readonly columns: readonly WorkItemGroup[]
  readonly lanes?:
    | readonly (WorkItemGroup & {
        readonly counts: ReadonlyMap<string, number>
      })[]
    | undefined
  readonly item: (list: BoardList, index: number) => WorkItem | undefined
  readonly ids: (
    list: BoardList,
    start: number,
    end: number,
    signal: SearchSignal,
  ) => Promise<readonly string[]>
  readonly locate: (
    id: string,
    preferred?: BoardList,
  ) => (BoardList & { readonly index: number }) | undefined
  readonly onRangeChange: (list: BoardList, start: number, end: number) => void
  readonly targets: (
    ids: readonly string[],
    signal: SearchSignal,
    from?: ReadonlyMap<string, BoardList>,
  ) => Promise<BoardTargets>
  readonly onMove: (
    move: BoardMove,
    settle: (result: 'accepted' | 'refused') => void,
  ) => void
}

export type WorkItemComment = {
  readonly id: string
  readonly author: PersonChoice
  readonly text: string
  readonly edited: boolean
  readonly time: { readonly text: string; readonly full: string }
  // The server does not have it yet, or refused it.
  readonly delivery?: ActivityComment['delivery']
  // Nothing is left of it but its replies.
  readonly deleted?: boolean
  // The comment that it answers.
  readonly parent?: string | undefined
  readonly replies?: number
  // The newest replies, which show without opening the thread.
  readonly latest?: readonly WorkItemComment[]
  // What this person may do with it. Without them: nothing.
  readonly actions?: readonly ('update' | 'delete')[] | undefined
  readonly files?: readonly RecordFile[]
  // All that a person can choose. Nobody chose one with a count of 0.
  readonly reactions?: readonly (Omit<CommentReaction, 'count'> & {
    readonly count: number
  })[]
}

export type WorkItemDetail = {
  readonly item: WorkItem
  readonly workflow?: {
    readonly nodes: readonly FlowNode[]
    readonly edges: readonly FlowEdge[]
    readonly current: string
    readonly onComplete: (node: string) => void
  }
  readonly following: boolean
  readonly onFollowingChange: (following: boolean) => void
  // What happened, with the comments among it, in the order of time.
  readonly activity?: {
    readonly entries: readonly (
      | ActivityChange
      | ActivityGroup
      | { readonly kind: 'comment'; readonly comment: WorkItemComment }
    )[]
    // Loads what is before the first one.
    readonly earlier?: ComponentProps<typeof ActivityFeed>['earlier']
    // In place of the entries while there are none.
    readonly emptyText?: string
  }
  readonly comments: readonly WorkItemComment[]
  // Loads the comments before the first one.
  readonly earlier?: ComponentProps<typeof ActivityFeed>['earlier']
  // In place of the comments while there are none.
  readonly emptyText?: string
  readonly mentions: readonly MentionCandidate[]
  readonly draft: string
  readonly onDraftChange: (text: string) => void
  readonly onComment: (message: ComposerMessage) => void
  // Resolves to the reason when the server refuses. Without it, nobody may write here.
  readonly onCorrect?:
    | ((id: string, message: ComposerMessage) => Promise<string | undefined>)
    | undefined
}

// The answered items of the days that a person looks at. The caller loads them when the days change.
export type WorkItemDays = {
  readonly items: readonly WorkItem[]
  readonly calendar?: ViewSchedule['calendar']
  readonly loading: boolean
  readonly onRangeChange: (first: CalendarDate, last: CalendarDate) => void
}

// What a new item gets from the place where a person asked for it.
export type WorkItemPreset = {
  readonly id: string
  readonly value: WorkItemValue | undefined
}

export type WorkItemStart = Partial<BoardList> & {
  readonly day?: CalendarDate | undefined
}

// How the items look in the views that show days. A saved view keeps it.
export type WorkItemDisplay = {
  // Without one each view has its own first scale.
  readonly scale?: TimelineScale | undefined
  // The field that colors the items: `status`, or one with options.
  readonly color?: string | undefined
}

// Each one has its entry in `view-looks.ts`.
export type WorkItemView = NonNullable<ViewSchedule['layout']> | 'board'

// The server took some of the changes before it refused the next ones.
export type WorkItemRefusal = {
  readonly reason: string
  readonly saved: readonly WorkItemChange[]
}

// Everything that the page shows and changes. The caller owns the data.
export type WorkItemsSource = {
  readonly locale: 'en' | 'zh-CN'
  readonly today: CalendarDate
  readonly calendar: WorkCalendar
  readonly schema: WorkItemSchema
  readonly view: WorkItemView
  readonly onViewChange: (view: WorkItemView) => void
  readonly display: WorkItemDisplay
  readonly onDisplayChange: (display: WorkItemDisplay) => void
  readonly query: ViewQuery
  readonly onQueryChange: (query: ViewQuery) => void
  readonly busy: boolean
  // Some rows are missing or old. The ones that came stay.
  readonly onRetry?: (() => void) | undefined
  readonly rows: WorkItemRows
  // Without it there is no board to show.
  readonly board?: WorkItemBoard | undefined
  // Without it there is no calendar to show.
  readonly days?: WorkItemDays | undefined
  // Resolves to the reason when the server refuses. The caller restores the old values.
  readonly onChange: (
    changes: readonly WorkItemChange[],
  ) => Promise<string | WorkItemRefusal | undefined>
  // A selection of all rows holds for the answered query. Only the server knows every item in it.
  readonly onBulkChange?:
    | ((
        selection: GridSelection,
        patch: WorkItemChange['patch'],
      ) => Promise<string | undefined>)
    | undefined
  // `opener` gets the focus back afterwards.
  readonly onCreate?:
    | ((start: WorkItemStart, opener?: FormDialogProps['returnFocus']) => void)
    | undefined
  readonly detail?: WorkItemDetail | undefined
  readonly onOpen: (id: string | undefined) => void
}

export type WorkItemsPageProps = {
  readonly title: string
  readonly type: WorkItemType
  readonly space: string
  readonly sidebarButton?: ReactNode
  readonly source: WorkItemsSource
}
