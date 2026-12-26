import type { BoardList, BoardProps } from './types'

export function listOf({ columnId, laneId }: BoardList): BoardList {
  return boardList(columnId, laneId)
}
export function boardList(columnId: string, laneId?: string): BoardList {
  return laneId === undefined ? { columnId } : { columnId, laneId }
}

export function listKey({ columnId, laneId }: BoardList) {
  return JSON.stringify([columnId, laneId])
}

export function sameList(a: BoardList | undefined, b: BoardList) {
  return a?.columnId === b.columnId && a.laneId === b.laneId
}

export function itemCount(board: BoardProps) {
  return board.itemCount ?? board.columns.reduce((sum, c) => sum + c.count, 0)
}

export function listCount(board: BoardProps, { columnId, laneId }: BoardList) {
  const column = board.columns.find((c) => c.id === columnId)
  if (!column) return
  if (!board.lanes) return laneId === undefined ? column.count : undefined
  const lane = board.lanes.find((l) => l.id === laneId)
  if (lane) return lane.counts.get(columnId) ?? 0
}
