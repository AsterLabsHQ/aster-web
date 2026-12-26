import type { Ref } from 'react'
import type { createOpenedTracker } from './navigation'
import type { GridSelection } from './row-selection'
import type {
  SearchSignal,
  CellContent,
  GridPerson,
  GridBulkBar,
  useGridFocus,
  CalendarDate,
  WorkCalendar,
  DateRangeLabels,
  ReorderLabels,
} from '@aster/ui'
import type { OptionHue } from '@aster/tokens'
import type { WindowAxis, WindowOffsets, WindowSnapshot } from './window'

export type GridDateRangeValue = {
  readonly start?: CalendarDate | undefined
  readonly end?: CalendarDate | undefined
}

export type GridOptionChoice = {
  readonly id: string
  readonly label: string
  readonly hue: OptionHue
  readonly variant?: 'subtle' | 'solid' | undefined
  readonly disabled?: boolean | undefined
}

export type GridTextEdit<Row> = {
  readonly kind: 'text'
  readonly value: (row: Row) => string
  readonly maxLength?: number | undefined
  readonly placeholder?: string | undefined
  readonly validate?: ((value: string) => string | undefined) | undefined
}

export type GridOptionsEdit<Row> =
  | {
      readonly kind: 'options'
      readonly choices: readonly GridOptionChoice[]
      readonly allowClear?: boolean | undefined
      readonly multiple?: false | undefined
      readonly value: (row: Row) => string | null
      readonly validate?:
        ((value: string | null) => string | undefined) | undefined
    }
  | {
      readonly kind: 'options'
      readonly choices: readonly GridOptionChoice[]
      readonly allowClear?: boolean | undefined
      readonly multiple: true
      readonly value: (row: Row) => readonly string[]
      readonly validate?:
        ((value: readonly string[]) => string | undefined) | undefined
    }

export type GridPersonEdit<Row> = {
  readonly kind: 'person'
  readonly search: (
    query: string,
    signal: SearchSignal,
  ) => Promise<readonly GridPerson[]>
  readonly resolve: (
    names: readonly string[],
    signal: SearchSignal,
  ) => Promise<ReadonlyMap<string, GridPerson>>
  readonly allowClear?: boolean | undefined
} & (
  | {
      readonly multiple?: false | undefined
      readonly value: (row: Row) => GridPerson | null
      readonly validate?:
        ((value: GridPerson | null) => string | undefined) | undefined
    }
  | {
      readonly multiple: true
      readonly value: (row: Row) => readonly GridPerson[]
      readonly validate?:
        ((value: readonly GridPerson[]) => string | undefined) | undefined
    }
)

export type GridDateRangeEdit<Row> = {
  readonly kind: 'dateRange'
  // One date, held as the start.
  readonly single?: boolean | undefined
  readonly value: (row: Row) => GridDateRangeValue
  readonly placeholder?: string | undefined
  readonly allowClear?: boolean | undefined
  readonly validate?:
    ((value: GridDateRangeValue) => string | undefined) | undefined
}

export type GridColumnEdit<Row> =
  | GridTextEdit<Row>
  | GridOptionsEdit<Row>
  | GridPersonEdit<Row>
  | GridDateRangeEdit<Row>

export type GridOptionsEditLabels = {
  readonly filterPlaceholder: string
  readonly emptyResultsText: string
  readonly clearLabel: string
  readonly removeLabel: (label: string) => string
}

export type GridPersonEditLabels = {
  readonly filterPlaceholder: string
  readonly emptyResultsText: string
  readonly searchingText: string
  readonly searchErrorText: string
  readonly clearLabel: string
  readonly removeLabel: (name: string) => string
}

export type GridEditLabels = {
  readonly options?: GridOptionsEditLabels | undefined
  readonly person?: GridPersonEditLabels | undefined
}

export type GridDatesConfig = {
  readonly parse: (text: string) => GridDateRangeValue | undefined
  readonly locale: string // BCP 47 tag, e.g. 'zh-CN' or 'en'
  readonly weekStartsOn: 0 | 1 // 0 = Sunday (en), 1 = Monday (zh-CN)
  readonly today: CalendarDate
  readonly calendar: WorkCalendar
  readonly labels: DateRangeLabels
}

export type GridColumn<
  Row,
  Edit extends GridColumnEdit<Row> | undefined =
    GridColumnEdit<Row> | undefined,
> = {
  id: string
  header: string
  width: number
  minWidth: number
  maxWidth: number
  pinned?: 'start'
  rowHeader?: true
  align?: 'start' | 'end'
  sort?: 'ascending' | 'descending'
  onSort?: () => void
  readonly copyText?: ((row: Row) => string) | undefined
  cell: (row: Row) => CellContent
  edit?: Edit | undefined
}

export type GridColumnWithoutDateRange<Row> = GridColumn<
  Row,
  Exclude<GridColumnEdit<Row>, GridDateRangeEdit<Row>>
>

export type GridCellStatus = 'pending' | { readonly error: string } | undefined

export type GridCellCommit =
  | {
      readonly kind: 'text'
      readonly rowId: string
      readonly columnId: string
      readonly value: string
      readonly previous: string
    }
  | {
      readonly kind: 'options-single'
      readonly rowId: string
      readonly columnId: string
      readonly value: string | null
      readonly previous: string | null
    }
  | {
      readonly kind: 'options-multiple'
      readonly rowId: string
      readonly columnId: string
      readonly value: readonly string[]
      readonly previous: readonly string[]
    }
  | {
      readonly kind: 'person-single'
      readonly rowId: string
      readonly columnId: string
      readonly value: GridPerson | null
      readonly previous: GridPerson | null
    }
  | {
      readonly kind: 'person-multiple'
      readonly rowId: string
      readonly columnId: string
      readonly value: readonly GridPerson[]
      readonly previous: readonly GridPerson[]
    }
  | {
      readonly kind: 'dateRange'
      readonly rowId: string
      readonly columnId: string
      readonly value: GridDateRangeValue
      readonly previous: GridDateRangeValue
    }

export type GridCommit = {
  readonly origin: 'edit' | 'clear' | 'cut' | 'paste' | 'fill'
  readonly cells: readonly [GridCellCommit, ...GridCellCommit[]]
}

export type GridSkippedCell = {
  readonly rowId: string
  readonly columnId: string
  readonly reason: 'read-only' | 'pending' | 'invalid' | 'changed'
  readonly message?: string | undefined
}

export type GridSkipped = {
  readonly origin: GridCommit['origin']
  readonly cells: readonly GridSkippedCell[]
  readonly outside: number
  readonly unreadable: boolean
}

export type GridCommitErrorContext<Row> = {
  readonly row: Row
  readonly rowId: string
  readonly columnId: string
  readonly header: string
  readonly error: string
}

export type DisplayRow<Row> =
  | ({
      kind: 'item'
      id: string
      // Several groups can show the same item. Selection and edits still use its id.
      groupId?: string | undefined
      row: Row
      expanded: boolean
    } & (
      | { depth: 0; expandable: false; posInSet?: never; setSize?: never }
      | {
          depth: number
          expandable: boolean
          posInSet: number
          setSize: number
        }
    ))
  | {
      kind: 'group'
      id: string
      depth?: number
      label: string
      hue?: OptionHue | undefined
      count: number
      countLabel: string
      collapsed: boolean
    }

export type GridHorizontalLayout = {
  readonly pinnedWidth: number
  readonly scrollingWidth: number
  readonly minWidth: number
}

export type GridSharedVertical = {
  readonly offsets: WindowOffsets
  readonly visibleHeight: number
  readonly view: WindowSnapshot
  readonly measureElement: WindowAxis['measureElement']
  readonly scrollToIndex: WindowAxis['scrollToIndex']
  readonly scrollToOffset: WindowAxis['scrollToOffset']
  readonly revealItemSubRange: WindowAxis['revealItemSubRange']
}

export type GridEmbeddedConfig = {
  readonly followOpened: ReturnType<typeof createOpenedTracker>
  readonly editingSchedule: boolean
  readonly tableFocus?: ReturnType<typeof useGridFocus> | undefined
  readonly bulkOpen?: boolean | undefined
  readonly sharedVertical: GridSharedVertical
  readonly activeRow: number
  readonly onActiveRowChange: (row: number) => void
  readonly horizontalStrip: HTMLElement | null
  readonly onHorizontalLayout: (layout: GridHorizontalLayout) => void
  readonly twoTierHeader?: boolean | undefined
}

export type GridCommonProps<Row> = {
  readonly opened?: { readonly id: string; readonly index: number } | undefined
  readonly focusRef?: Ref<HTMLElement> | undefined
  readonly rangeLabels: {
    readonly selected: (rows: number, columns: number) => string
    readonly copied: (cells: number) => string
  }
  label: string
  columns: readonly GridColumn<Row>[]
  rowCount: number
  getRow: (index: number) => DisplayRow<Row> | undefined
  readonly bulkBar?: GridBulkBar | undefined
  selection: GridSelection
  onSelectionChange: (selection: GridSelection) => void
  readonly itemCount: number
  readonly rowIds: (
    start: number,
    end: number,
    signal: SearchSignal,
  ) => Promise<readonly string[]>
  selectRowLabel: (row: Row) => string
  onGroupToggle: (groupId: string) => void
  onExpandToggle: (rowId: string) => void
  onColumnResize: (columnId: string, width: number) => void
  resizeLabel: (header: string) => string
  emptyText: string
  rowNumbers?: boolean | undefined
  tree?: boolean | undefined
  formatRowNumber: (index: number) => string
  formatCount: (count: number, capped: boolean) => string
  selectAllLabel: string
  resizeMenu: (header: string) => string
  narrowLabel: string
  widenLabel: string
}

export type GridEditingProps<Row, Dates = GridDatesConfig> =
  | {
      readonly columns: readonly GridColumn<Row>[]
      readonly onCommit?: undefined
      readonly onSkip?: never
      readonly onUndo?: never
      readonly onRedo?: never
      readonly pasteLabels?: never
      readonly canEdit?: never
      readonly cellStatus?: never
      readonly pendingLabel?: never
      readonly formatCommitError?: never
      readonly editDiscardedText?: never
      readonly conflictHintText?: never
      readonly editLabels?: never
      readonly dates?: never
    }
  | ({
      readonly canEdit: (row: Row, columnId: string) => boolean
      readonly onCommit: (commit: GridCommit) => void | Promise<void>
      readonly onSkip: (skipped: GridSkipped) => void
      readonly onUndo: () => void
      readonly onRedo: () => void
      readonly pasteLabels: {
        readonly resolving: string
        readonly cancel: string
      }
      readonly cellStatus: (rowId: string, columnId: string) => GridCellStatus
      readonly pendingLabel: string
      readonly formatCommitError: (
        failure: GridCommitErrorContext<Row>,
      ) => string
      readonly editDiscardedText: (header: string) => string
      readonly conflictHintText?: string | undefined
      readonly editLabels?: GridEditLabels | undefined
    } & (
      | {
          readonly columns: readonly GridColumnWithoutDateRange<Row>[]
          readonly dates?: Dates | undefined
        }
      | {
          readonly columns: readonly GridColumn<Row>[]
          readonly dates: Dates
        }
    ))

type GridStandaloneEditingProps<Row> =
  | (Extract<GridEditingProps<Row>, { readonly onCommit?: undefined }> & {
      readonly resultKey?: string | undefined
      readonly layoutRevision?: string | number | undefined
    })
  | (Exclude<GridEditingProps<Row>, { readonly onCommit?: undefined }> & {
      readonly resultKey: string
      readonly layoutRevision: string | number
    })

type GridOrder<Row> = {
  readonly labels: ReorderLabels
  readonly name: (row: Row) => string
} & (
  | { readonly sorted: string; readonly onMove?: never }
  | {
      readonly sorted?: never
      readonly onMove: (
        selection: GridSelection,
        placement: { readonly beforeId: string } | { readonly afterId: string },
      ) => Promise<void>
    }
)

export type GridProps<Row> =
  | (Omit<GridCommonProps<Row>, 'columns'> &
      GridStandaloneEditingProps<Row> & {
        embedded?: undefined
        readonly ordering?: GridOrder<Row> | undefined
        fill?: boolean
        onRangeChange: (start: number, end: number) => void
      })
  | (Omit<GridCommonProps<Row>, 'columns'> &
      GridEditingProps<Row> & {
        readonly resultKey: string
        readonly layoutRevision: string | number
        embedded: GridEmbeddedConfig
        readonly ordering?: never
        fill?: never
        onRangeChange?: never
      })

export type { CellContent, GridPerson }
