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
  board: Projection,
  id: string,
  direction: number,
): BoardMove | undefined {
  const origin = board.locateCard(id)
  if (
    !origin ||
    board.moving?.order !== 'manual' ||
    board.pending?.has(id) === true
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

function knownPosition(
  board: BoardProps,
  original: Pick<BoardProps, 'locateCard'>,
  id: string,
) {
  const position = board.locateCard(id) ?? original.locateCard(id)
  if (!position) return
  const { columnId, index } = position
  const column = board.columns.find((c) => c.id === columnId)
  if (!column || index < 0 || index >= column.count) return
  const card = board.getCard(columnId, index)
  if (card === undefined || card.id === id) return position
}
export function dragValid(
  board: Projection,
  ids: readonly string[],
  original: BoardProps,
) {
  const moving = board.moving
  return (
    !!moving &&
    ids.length > 0 &&
    ids.every(
      (id) =>
        board.pending?.has(id) !== true &&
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
  pending?: ReadonlySet<string>
  sourcePosition?: (at: Position) => Position | undefined
  sourceRange?: (
    column: string,
    from: number,
    to: number,
  ) => { first: number; last: number }
}
export function projectBoard(
  board: Projection,
  move: BoardMove,
  cards: ReadonlyMap<string, BoardCard>,
  original: Pick<BoardProps, 'locateCard'> = board,
): Projection {
  const { cardIds, toColumn, place } = move
  const target = board.columns.find((column) => column.id === toColumn)
  if (!target) return board
  const locate = (id: string) => knownPosition(board, original, id)
  const removed = new Map<string, number[]>()
  const inserted = new Map<string, number>()
  const origins: Position[] = []
  for (const [offset, id] of cardIds.entries()) {
    inserted.set(id, offset)
    const origin = locate(id)
    if (!origin) return board
    origins.push(origin)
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
    sourcePosition({ columnId, index }) {
      const i = sourceIndex(columnId, index)
      const at =
        i === undefined ? origins.at(index - start) : { columnId, index: i }
      if (at) return board.sourcePosition?.(at) ?? at
    },
    sourceRange(column, from, to) {
      const range = sourceRange(column, from, to)
      return board.sourceRange?.(column, range.first, range.last) ?? range
    },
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
      if (id === undefined) return
      const at = locate(id)
      return (at && board.getCard(at.columnId, at.index)) ?? cards.get(id)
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

type Position = NonNullable<ReturnType<BoardProps['locateCard']>>
export type Waiting = {
  move: BoardMove
  cards: ReadonlyMap<string, BoardCard>
  positions: ReadonlyMap<string, Position>
  outer: BoardMove['place'] | undefined
}

// Keep the positions needed after eviction without retaining older projections.
export function waitingMove(
  board: Projection,
  move: BoardMove,
  original: BoardProps = board,
): Waiting {
  const positions = new Map<string, Position>()
  const { place, cardIds } = move
  function keep(id?: string) {
    if (id === undefined) return
    const at = board.locateCard(id) ?? original.locateCard(id)
    if (at) positions.set(id, board.sourcePosition?.(at) ?? at)
  }
  let outer: BoardMove['place'] | undefined
  for (const id of cardIds) keep(id)
  if (place.kind === 'between') {
    keep(place.before)
    keep(place.after)
    const pending = board.pending
    const edge =
      place.before !== undefined ? board.locateCard(place.before) : undefined
    const column = board.columns.find((c) => c.id === move.toColumn)
    if (
      edge &&
      pending &&
      column &&
      place.after !== undefined &&
      pending.has(place.after) &&
      place.before !== undefined &&
      pending.has(place.before)
    ) {
      // Both neighbors may leave together if a batch is refused.
      outer = placeAt(
        edge.index,
        column.count,
        (i) => board.getCard(column.id, i)?.id,
        new Set([...pending, ...cardIds]),
      )
      if (outer?.kind === 'between') {
        keep(outer.after)
        keep(outer.before)
      }
    }
  }
  return {
    move,
    positions,
    outer,
    cards: new Map([
      ...moveCards(original, cardIds),
      ...moveCards(board, cardIds),
    ]),
  }
}

export function projectMoves(
  source: BoardProps,
  queue: readonly Waiting[],
): Projection {
  if (!queue.length) return source
  const pending = new Set<string>()
  const positions = new Map<string, Position>()
  for (const item of queue) {
    for (const [id, at] of item.positions) positions.set(id, at)
    for (const id of item.move.cardIds) pending.add(id)
  }
  const saved = { locateCard: (id: string) => positions.get(id) }
  let board: Projection = {
    ...source,
    locateCard: (id) =>
      source.locateCard(id) ?? knownPosition(source, saved, id),
  }
  for (const { move, cards, outer } of queue) {
    const { place, toColumn } = move
    const lost = (id?: string) =>
      id === undefined || board.locateCard(id)?.columnId !== toColumn
    const useOuter =
      outer !== undefined &&
      place.kind === 'between' &&
      lost(place.after) &&
      lost(place.before)
    board = projectBoard(
      board,
      useOuter ? { ...move, place: outer } : move,
      cards,
    )
  }
  return { ...board, pending }
}

export function sameOrder(
  board: BoardProps,
  { cardIds, toColumn, place }: BoardMove,
) {
  const first = cardIds.at(0)
  if (first === undefined) return false
  const at = board.locateCard(first)
  if (!at || at.columnId !== toColumn) return false
  if (place.kind === 'sorted')
    return cardIds.every((id) => board.locateCard(id)?.columnId === toColumn)
  if (
    !cardIds.every((id, i) => board.getCard(toColumn, at.index + i)?.id === id)
  )
    return false
  const end = at.index + cardIds.length
  if (place.kind !== 'between')
    return place.kind === 'start'
      ? at.index === 0
      : end === board.columns.find((c) => c.id === toColumn)?.count
  return (
    (place.before !== undefined &&
      board.getCard(toColumn, end)?.id === place.before) ||
    (place.after !== undefined &&
      at.index > 0 &&
      board.getCard(toColumn, at.index - 1)?.id === place.after)
  )
}
