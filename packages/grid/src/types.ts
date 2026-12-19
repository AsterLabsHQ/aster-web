import type { GridSelection } from './row-selection'
import type {
  GridBulkBar,
  useGridFocus,
  CalendarDate,
  WorkCalendar,
  DateRangeLabels,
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

export type GridPerson = {
  readonly memberId: string
  readonly name: string
  readonly src?: string | undefined
  readonly agent?: boolean | undefined
}

export type GridSearchSignal = {
  readonly aborted: boolean
  addEventListener: (
    type: 'abort',
    listener: () => void,
    options?: { once: boolean },
  ) => void
  removeEventListener: (type: 'abort', listener: () => void) => void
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
    signal: GridSearchSignal,
  ) => Promise<readonly GridPerson[]>
  readonly resolve: (
    names: readonly string[],
    signal: GridSearchSignal,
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

export type CellContent =
  | { kind: 'text'; text: string }
  | {
      kind: 'options'
      options: readonly {
        label: string
        hue: OptionHue
        variant?: 'subtle' | 'solid' | undefined
      }[]
      overflowText: (hidden: number) => string
      overflowLabel: (hidden: number) => string
    }
  | {
      kind: 'person'
      name: string
      memberId: string
      src?: string | undefined
      agent?: boolean | undefined
    }
  | {
      kind: 'people'
      people: readonly GridPerson[]
      label: string
      overflowText: (hidden: number) => string
      overflowLabel: (hidden: number) => string
    }
  | { kind: 'date'; text: string }
  | { kind: 'node'; name: string; state: string; hue: OptionHue }
  | { kind: 'risk'; text: string; tone: 'destructive' | 'warning' }
  | { kind: 'link'; text: string; onOpen: () => void }
  | { kind: 'empty' }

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
      label: string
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
    signal: GridSearchSignal,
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

export type GridProps<Row> =
  | (Omit<GridCommonProps<Row>, 'columns'> &
      GridStandaloneEditingProps<Row> & {
        embedded?: undefined
        onRangeChange: (start: number, end: number) => void
      })
  | (Omit<GridCommonProps<Row>, 'columns'> &
      GridEditingProps<Row> & {
        readonly resultKey: string
        readonly layoutRevision: string | number
        embedded: GridEmbeddedConfig
        onRangeChange?: never
      })
