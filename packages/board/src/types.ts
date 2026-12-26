import type { GridSelection, GridBulkBar } from '@aster/grid'
import type { Ref } from 'react'
import type { BoardLabels, FormDialogProps, SearchSignal } from '@aster/ui'
import type {
  BoardCardData as BoardCard,
  BoardColumnData as BoardColumn,
} from '@aster/ui'
export type { BoardCard, BoardColumn }
export type { BoardFact } from '@aster/ui'
export type BoardList = {
  readonly columnId: string
  readonly laneId?: string
}
type Permissions = ReadonlyMap<string, { readonly reason: string } | 'allowed'>
export type BoardTargets = {
  readonly columns: Permissions
  readonly lanes?: Permissions
  readonly rankReason?: string | undefined
}
export type BoardMove = {
  readonly cardIds: readonly string[]
  // The same item can appear in several columns. Only this occurrence moves.
  readonly from?: ReadonlyMap<string, BoardList>
  readonly to: BoardList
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
  readonly moved: (
    cards: { readonly key: string; readonly count: number },
    destination:
      { column: string; lane?: string } | { lane: string; column?: never },
  ) => string
}

export type BoardLane = Omit<BoardColumn, 'limit'> & {
  readonly counts: ReadonlyMap<string, number>
}

export type BoardProps = (
  | {
      readonly lanes: readonly BoardLane[]
      readonly onLaneToggle: (id: string) => void
    }
  | { readonly lanes?: never; readonly onLaneToggle?: never }
) & {
  readonly opened?: string | undefined
  readonly focusRef?: Ref<HTMLElement> | undefined
  readonly moving?:
    | {
        readonly order: 'manual' | 'sorted'
        readonly selectionLimit?: { count: number; reason: string } | undefined
        readonly addsCard?:
          | ((id: string, destination: BoardList, source: BoardList) => boolean)
          | undefined
        readonly targets: (
          cardIds: readonly string[],
          signal: SearchSignal,
          from?: ReadonlyMap<string, BoardList>,
        ) => Promise<BoardTargets>
        readonly onMove: (
          move: BoardMove,
          settle: (result: 'accepted' | 'refused') => void,
        ) => void
        readonly labels: BoardMovingLabels
      }
    | undefined
  readonly label: string
  readonly resultKey: string
  // Count each item once, even when it has cards in several columns.
  readonly itemCount?: number | undefined
  readonly columns: readonly BoardColumn[]
  readonly cardIds: (
    list: BoardList,
    start: number,
    end: number,
    signal: SearchSignal,
  ) => Promise<readonly string[]>
  readonly locateCard: (
    id: string,
    preferred?: BoardList,
  ) => (BoardList & { readonly index: number }) | undefined
  readonly getCard: (list: BoardList, index: number) => BoardCard | undefined // undefined: loading
  readonly onRangeChange: (list: BoardList, start: number, end: number) => void
  readonly onOpen: (cardId: string) => void
  readonly onColumnToggle: (columnId: string) => void
  readonly onAdd?:
    | ((
        preset: Partial<BoardList>,
        opener?: FormDialogProps['returnFocus'],
      ) => void)
    | undefined
  readonly selection: GridSelection
  readonly onSelectionChange: (selection: GridSelection) => void
  readonly bulkBar?: GridBulkBar | undefined
  readonly labels: BoardLabels
}
