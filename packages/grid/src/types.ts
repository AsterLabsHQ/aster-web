import type { OptionHue } from '@aster/tokens'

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

export type GridProps<Row> = {
  label: string
  columns: readonly GridColumn<Row>[]
  rowCount: number
  getRow: (index: number) => DisplayRow<Row> | undefined
  onRangeChange: (start: number, end: number) => void
  selection: ReadonlySet<string>
  onSelectionChange: (ids: Set<string>) => void
  selectRowLabel: (row: Row) => string
  onGroupToggle: (groupId: string) => void
  onExpandToggle: (rowId: string) => void
  onColumnResize: (columnId: string, width: number) => void
  resizeLabel: (header: string) => string
  emptyText: string
  rowNumbers?: boolean
  tree?: boolean
  formatRowNumber: (index: number) => string
  formatCount: (count: number, capped: boolean) => string
  selectionHeader: string
  resizeMenu: (header: string) => string
  narrowLabel: string
  widenLabel: string
}
