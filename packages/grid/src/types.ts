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

export type GridProps<Row> =
  | (GridCommonProps<Row> & {
      embedded?: undefined
      onRangeChange: (start: number, end: number) => void
    })
  | (GridCommonProps<Row> & {
      embedded: GridEmbeddedConfig
      onRangeChange?: never
    })
