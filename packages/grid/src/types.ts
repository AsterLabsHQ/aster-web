import type { OptionHue } from '@aster/tokens'
import type { WindowAxis, WindowSnapshot } from './window'

export type CellContent =
  | { kind: 'text'; text: string }
  | {
      kind: 'options'
      options: readonly { label: string; hue: OptionHue }[]
      overflowText: (hidden: number) => string
      overflowLabel: (hidden: number) => string
    }
  | { kind: 'person'; name: string; memberId: string; agent?: boolean }
  | { kind: 'date'; text: string }
  | { kind: 'node'; name: string; state: string; hue: OptionHue }
  | { kind: 'risk'; text: string; tone: 'destructive' | 'warning' }
  | { kind: 'link'; text: string; onOpen: () => void }
  | { kind: 'empty' }

export type GridTextEdit<Row> = {
  readonly kind: 'text'
  readonly value: (row: Row) => string
  readonly maxLength?: number | undefined
  readonly placeholder?: string | undefined
  readonly validate?: ((value: string) => string | undefined) | undefined
}

export type GridColumnEdit<Row> = GridTextEdit<Row>

export type GridColumn<Row> = {
  id: string
  header: string
  width: number
  minWidth: number
  maxWidth: number
  pinned?: 'start'
  rowHeader?: true
  align?: 'start' | 'end'
  sort?: 'ascending' | 'descending'
  cell: (row: Row) => CellContent
  edit?: GridColumnEdit<Row> | undefined
}

export type GridCellStatus = 'pending' | { readonly error: string } | undefined

export type GridCellCommit = {
  readonly kind: 'text'
  readonly rowId: string
  readonly columnId: string
  readonly value: string
  readonly previous: string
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
  readonly view: WindowSnapshot
  readonly measureElement: WindowAxis['measureElement']
  readonly scrollToIndex: WindowAxis['scrollToIndex']
  readonly scrollToOffset: WindowAxis['scrollToOffset']
  readonly revealItemSubRange: WindowAxis['revealItemSubRange']
}

export type GridEmbeddedConfig = {
  readonly sharedVertical: GridSharedVertical
  readonly activeRow: number
  readonly onActiveRowChange: (row: number) => void
  readonly horizontalStrip: HTMLElement | null
  readonly onHorizontalLayout: (layout: GridHorizontalLayout) => void
  readonly twoTierHeader?: boolean | undefined
}

type GridCommonProps<Row> = {
  label: string
  columns: readonly GridColumn<Row>[]
  rowCount: number
  getRow: (index: number) => DisplayRow<Row> | undefined
  selection: ReadonlySet<string>
  onSelectionChange: (ids: Set<string>) => void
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
  selectionHeader: string
  resizeMenu: (header: string) => string
  narrowLabel: string
  widenLabel: string
}

type GridEditingProps<Row> =
  | {
      readonly onCellCommit?: undefined
      readonly canEdit?: never
      readonly cellStatus?: never
      readonly pendingLabel?: never
      readonly formatCommitError?: never
      readonly editDiscardedText?: never
      readonly conflictHintText?: never
    }
  | {
      readonly canEdit: (row: Row, columnId: string) => boolean
      readonly onCellCommit: (commit: GridCellCommit) => void | Promise<void>
      readonly cellStatus: (rowId: string, columnId: string) => GridCellStatus
      readonly pendingLabel: string
      readonly formatCommitError: (
        failure: GridCommitErrorContext<Row>,
      ) => string
      readonly editDiscardedText: (header: string) => string
      readonly conflictHintText?: string | undefined
    }

type GridStandaloneEditingProps<Row> =
  | (Extract<GridEditingProps<Row>, { readonly onCellCommit?: undefined }> & {
      readonly resultKey?: string | undefined
      readonly layoutRevision?: string | number | undefined
    })
  | (Exclude<GridEditingProps<Row>, { readonly onCellCommit?: undefined }> & {
      readonly resultKey: string
      readonly layoutRevision: string | number
    })

export type GridProps<Row> =
  | (GridCommonProps<Row> &
      GridStandaloneEditingProps<Row> & {
        embedded?: undefined
        onRangeChange: (start: number, end: number) => void
      })
  | (GridCommonProps<Row> &
      GridEditingProps<Row> & {
        readonly resultKey: string
        readonly layoutRevision: string | number
        embedded: GridEmbeddedConfig
        onRangeChange?: never
      })
