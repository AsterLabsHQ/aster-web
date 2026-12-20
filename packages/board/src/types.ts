import type { GridSelection, GridBulkBar } from '@aster/grid'
import type { BoardLabels, SearchSignal } from '@aster/ui'
import type {
  BoardCardData as BoardCard,
  BoardColumnData as BoardColumn,
} from '@aster/ui'
export type { BoardCard, BoardColumn }
export type { BoardFact } from '@aster/ui'
export type BoardMove = {
  readonly cardIds: readonly string[]
  readonly toColumn: string
  readonly place:
    | { readonly kind: 'sorted' }
    | { readonly kind: 'start' | 'end' }
    | {
        readonly kind: 'between'
        readonly after?: string
        readonly before?: string
      }
}

export type BoardMovingLabels = {
  readonly moveTo: string
  readonly up: string
  readonly down: string
  readonly sortedBy: string
  readonly pending: string
  readonly moved: (key: string, column: string) => string
}

export type BoardProps = {
  readonly moving?:
    | {
        readonly order: 'manual' | 'sorted'
        readonly targets: (
          cardIds: readonly string[],
          signal: SearchSignal,
        ) => Promise<
          ReadonlyMap<string, { readonly reason: string } | 'allowed'>
        >
        readonly onMove: (
          move: BoardMove,
          settle: (result: 'accepted' | 'refused') => void,
        ) => void
        readonly labels: BoardMovingLabels
      }
    | undefined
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
