import type { GridSelection, GridBulkBar } from '@aster/grid'
import type { BoardLabels, SearchSignal } from '@aster/ui'
import type {
  BoardCardData as BoardCard,
  BoardColumnData as BoardColumn,
} from '@aster/ui'
export type { BoardCard, BoardColumn }
export type { BoardFact } from '@aster/ui'
export type BoardProps = {
  readonly label: string
  readonly resultKey: string
  readonly columns: readonly BoardColumn[]
  readonly cardIds: (
    columnId: string,
    start: number,
    end: number,
    signal: SearchSignal,
  ) => Promise<readonly string[]>
  readonly locateCard: (
    id: string,
  ) => { readonly columnId: string; readonly index: number } | undefined
  readonly getCard: (columnId: string, index: number) => BoardCard | undefined // undefined: loading
  readonly onRangeChange: (columnId: string, start: number, end: number) => void
  readonly onOpen: (cardId: string) => void
  readonly onColumnToggle: (columnId: string) => void
  readonly onAdd?: ((columnId: string) => void) | undefined
  readonly selection: GridSelection
  readonly onSelectionChange: (selection: GridSelection) => void
  readonly bulkBar?: GridBulkBar | undefined
  readonly labels: BoardLabels
}
