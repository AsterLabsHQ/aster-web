import type { BoardCard, BoardMove, BoardProps } from './types'

type Slot = { index: number; start: number; end: number }
type Read = (index: number) => string | undefined

function placeAt(
  index: number,
  count: number,
  read: Read,
  ids: ReadonlySet<string>,
): BoardMove['place'] | undefined {
  function neighbor(at: number, step: number) {
    while (at >= 0 && at < count) {
      const id = read(at)
      if (id === undefined || !ids.has(id)) return id
      at += step
    }
    return null
  }
  const after = neighbor(index - 1, -1)
  const before = neighbor(index, 1)
  if (after === null) return { kind: 'start' }
  if (before === null) return { kind: 'end' }
  if (after === undefined && before === undefined) return
  return {
    kind: 'between',
    ...(after === undefined ? {} : { after }),
    ...(before === undefined ? {} : { before }),
  }
}

export function dropAt(
  items: readonly Slot[],
  y: number,
  count: number,
  read: Read,
  ids: ReadonlySet<string>,
): { line: number; place: BoardMove['place'] } | undefined {
  if (!count) return { line: 0, place: { kind: 'start' } }
  // The active row can be mounted far outside the current window.
  const next = items.findIndex((item) => y < (item.start + item.end) / 2)
  const above = next === 0 ? undefined : items.at(next === -1 ? -1 : next - 1)
  const below = next === -1 ? undefined : items.at(next)
  if ((!above && below?.index !== 0) || (!below && above?.index !== count - 1))
    return
  if (above && below && above.index + 1 !== below.index) return
  const line =
    above && below
      ? (above.end + below.start) / 2
      : (above?.end ?? below?.start)
  const place = placeAt(below?.index ?? count, count, read, ids)
  if (place && line !== undefined) return { line, place }
}

export function stepMove(
  board: BoardProps,
  id: string,
  direction: number,
): BoardMove | undefined {
  const origin = board.locateCard(id)
  if (
    !origin ||
    board.moving?.order !== 'manual' ||
    board.moving.pending.has(id)
  )
    return
  const { columnId, index } = origin
  const column = board.columns.find((item) => item.id === columnId)
  if (!column || index + direction < 0 || index + direction >= column.count)
    return
  const place = placeAt(
    index + (direction < 0 ? -1 : 2),
    column.count,
    (i) => board.getCard(columnId, i)?.id,
    new Set([id]),
  )
  if (place) return { cardIds: [id], toColumn: columnId, place }
}

function knownPosition(board: BoardProps, original: BoardProps, id: string) {
  const position = board.locateCard(id) ?? original.locateCard(id)
  if (!position) return
  const { columnId, index } = position
  const column = board.columns.find((c) => c.id === columnId)
  if (!column || index < 0 || index >= column.count) return
  const card = board.getCard(columnId, index)
  if (card === undefined || card.id === id) return position
}
export function dragValid(
  board: BoardProps,
  ids: readonly string[],
  original: BoardProps,
) {
  const moving = board.moving
  return (
    !!moving &&
    ids.length > 0 &&
    ids.every(
      (id) =>
        !moving.pending.has(id) &&
        knownPosition(board, original, id) !== undefined,
    )
  )
}

export function moveCards(
  board: BoardProps,
  ids: readonly string[],
): ReadonlyMap<string, BoardCard> {
  const cards = new Map<string, BoardCard>()
  for (const id of ids) {
    const at = board.locateCard(id)
    const card = at && board.getCard(at.columnId, at.index)
    if (card?.id === id) cards.set(id, card)
  }
  return cards
}

function lowerBound(values: readonly number[], index: number) {
  let low = 0
  let high = values.length
  while (low < high) {
    const mid = Math.floor((low + high) / 2)
    if ((values.at(mid) ?? Infinity) < index) low = mid + 1
    else high = mid
  }
  return low
}

// Store only the holes left by moving cards. Windows stay in server coordinates.
export type Projection = BoardProps & {
  sourceRange?: (
    column: string,
    from: number,
    to: number,
  ) => { first: number; last: number }
}
export function projectBoard(
  board: BoardProps,
  move: BoardMove,
  cards: ReadonlyMap<string, BoardCard>,
  original: BoardProps = board,
): Projection {
  const { cardIds, toColumn, place } = move
  const target = board.columns.find((column) => column.id === toColumn)
  if (!target) return board
  const locate = (id: string) => knownPosition(board, original, id)
  const removed = new Map<string, number[]>()
  const inserted = new Map<string, number>()
  for (const [offset, id] of cardIds.entries()) {
    inserted.set(id, offset)
    const origin = locate(id)
    if (!origin) return board
    const holes = removed.get(origin.columnId) ?? []
    holes.push(origin.index)
    removed.set(origin.columnId, holes)
  }
  const gaps = new Map<string, number[]>()
  for (const [id, holes] of removed) {
    holes.sort((a, b) => a - b)
    gaps.set(
      id,
      holes.map((index, i) => index - i),
    )
  }
  let boundary = place.kind === 'end' ? target.count : 0
  if (place.kind === 'between') {
    const before = place.before === undefined ? undefined : locate(place.before)
    const after = place.after === undefined ? undefined : locate(place.after)
    if (before?.columnId === toColumn) boundary = before.index
    else if (after?.columnId === toColumn) boundary = after.index + 1
    else return board
  }
  const start = boundary - lowerBound(removed.get(toColumn) ?? [], boundary)
  const end = start + cardIds.length
  function sourceIndex(column: string, index: number) {
    if (column === toColumn && index >= start) {
      if (index < end) return
      index -= cardIds.length
    }
    return index + lowerBound(gaps.get(column) ?? [], index + 1)
  }
  function sourceRange(column: string, from: number, to: number) {
    if (column === toColumn) {
      if (from >= start && from < end) from = end
      if (to > start && to <= end) to = start
    }
    if (from >= to) return { first: 0, last: 0 }
    return {
      first: sourceIndex(column, from) ?? 0,
      last: (sourceIndex(column, to - 1) ?? -1) + 1,
    }
  }
  return {
    ...board,
    sourceRange,
    columns: board.columns.map((column) => ({
      ...column,
      count:
        column.count -
        (removed.get(column.id)?.length ?? 0) +
        (column.id === toColumn ? cardIds.length : 0),
    })),
    locateCard(id) {
      const offset = inserted.get(id)
      if (offset !== undefined)
        return { columnId: toColumn, index: start + offset }
      const at = board.locateCard(id)
      if (!at) return
      const index =
        at.index - lowerBound(removed.get(at.columnId) ?? [], at.index)
      return {
        columnId: at.columnId,
        index:
          at.columnId === toColumn && index >= start
            ? index + cardIds.length
            : index,
      }
    },
    getCard(column, index) {
      const source = sourceIndex(column, index)
      if (source !== undefined) return board.getCard(column, source)
      const id = cardIds.at(index - start)
      return id === undefined ? undefined : cards.get(id)
    },
    onRangeChange(column, from, to) {
      const { first, last } = sourceRange(column, from, to)
      board.onRangeChange(column, first, last)
    },
    async cardIds(column, from, to, signal) {
      const { first, last } = sourceRange(column, from, to)
      const source =
        first < last ? await board.cardIds(column, first, last, signal) : []
      const ids: string[] = []
      for (let index = from; index < to; index++) {
        const at = sourceIndex(column, index)
        const id =
          at === undefined ? cardIds.at(index - start) : source.at(at - first)
        if (id === undefined) throw Error('BOARD_RANGE_INCOMPLETE')
        ids.push(id)
      }
      return ids
    },
  }
}
