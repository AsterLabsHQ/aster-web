import type {
  BoardCard,
  BoardMove,
  BoardProps,
  BoardList,
  BoardTargets,
} from './types'
import { boardList, listKey, listOf, listCount, sameList } from './lists'

export function commonOrigin(
  ids: readonly string[],
  locate: BoardProps['locateCard'],
): Partial<BoardList> {
  const first = ids.at(0)
  const at = first === undefined ? undefined : locate(first)
  if (!at) return {}
  let columnId: string | undefined = at.columnId
  let laneId = at.laneId
  for (const id of ids) {
    const other = locate(id)
    if (other?.columnId !== columnId) columnId = undefined
    if (other?.laneId !== laneId) laneId = undefined
    if (columnId === undefined && laneId === undefined) break
  }
  return {
    ...(columnId === undefined ? {} : { columnId }),
    ...(laneId === undefined ? {} : { laneId }),
  }
}

export function targetReason(
  targets: BoardTargets | undefined,
  { columnId, laneId }: Partial<BoardList>,
  own: Partial<BoardList>,
) {
  if (!targets) return
  if (columnId !== undefined && columnId !== own.columnId) {
    const column = targets.columns.get(columnId)
    if (column !== undefined && column !== 'allowed') return column.reason
  }
  if (laneId !== undefined && laneId !== own.laneId) {
    const lane = targets.lanes?.get(laneId)
    if (lane !== undefined && lane !== 'allowed') return lane.reason
  }
}

type Slot = { index: number; start: number; end: number }
type Read = (index: number) => string | undefined

function placeAt(
  index: number,
  count: number,
  read: Read,
  ids: ReadonlySet<string>,
  mode: 'drop' | 'step',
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
  if (mode === 'step' && (after === undefined || before === undefined)) return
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
  shown = count,
): { line: number; place: BoardMove['place'] } | undefined {
  if (!count) return { line: 0, place: { kind: 'start' } }
  // The active row can be mounted far outside the current window.
  const next = items.findIndex((item) => y < (item.start + item.end) / 2)
  const above = next === 0 ? undefined : items.at(next === -1 ? -1 : next - 1)
  const below = next === -1 ? undefined : items.at(next)
  if ((!above && below?.index !== 0) || (!below && above?.index !== shown - 1))
    return
  if (above && below && above.index + 1 !== below.index) return
  const line =
    above && below
      ? (above.end + below.start) / 2
      : (above?.end ?? below?.start)
  const place = placeAt(
    below?.index ?? shown,
    count,
    (index) => (index < shown ? read(index) : undefined),
    ids,
    'drop',
  )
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
  const { index } = origin
  const to = listOf(origin)
  const count = listCount(board, to)
  if (
    count === undefined ||
    index + direction < 0 ||
    index + direction >= count
  )
    return
  const place = placeAt(
    index + (direction < 0 ? -1 : 2),
    count,
    (i) => board.getCard(to, i)?.id,
    new Set([id]),
    'step',
  )
  if (place) return { cardIds: [id], to, place }
}

function knownPosition(
  board: BoardProps,
  original: Pick<BoardProps, 'locateCard'>,
  id: string,
) {
  const position = board.locateCard(id) ?? original.locateCard(id)
  if (!position) return
  const { index } = position
  const count = listCount(board, position)
  if (count === undefined || index < 0 || index >= count) return
  const card = board.getCard(listOf(position), index)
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
    const card = at && board.getCard(listOf(at), at.index)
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

type Insertion = { list: BoardList; ids: string[]; start: number }

function projectTotals(
  board: BoardProps,
  origins: Iterable<Position>,
  insertions: Iterable<Insertion>,
): BoardProps {
  const changes = new Map<string, number>()
  const cells = new Map<string, Map<string, number>>()
  function change({ columnId, laneId }: BoardList, delta: number) {
    changes.set(columnId, (changes.get(columnId) ?? 0) + delta)
    if (laneId === undefined) return
    const row = cells.get(laneId) ?? new Map<string, number>()
    row.set(columnId, (row.get(columnId) ?? 0) + delta)
    cells.set(laneId, row)
  }
  for (const at of origins) change(at, -1)
  for (const { list, ids } of insertions) change(list, ids.length)
  const columns = board.columns.map((column) => {
    const delta = changes.get(column.id)
    return delta !== undefined && delta !== 0
      ? { ...column, count: column.count + delta }
      : column
  })
  if (!board.lanes) return { ...board, columns }
  const lanes = board.lanes.map((lane) => {
    const row = cells.get(lane.id)
    if (!row) return lane
    const counts = new Map(lane.counts)
    let count = lane.count
    for (const [id, delta] of row) {
      counts.set(id, (counts.get(id) ?? 0) + delta)
      count += delta
    }
    return { ...lane, count, counts }
  })
  return { ...board, columns, lanes }
}

// Windows stay in server coordinates while cards move between cells.
export type Projection = BoardProps & {
  pending?: ReadonlySet<string>
  sourcePosition?: (at: Position) => Position | undefined
  sourceRange?: (
    list: BoardList,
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
  const { cardIds, to: destination, place } = move
  const locate = (id: string) => knownPosition(board, original, id)
  const removed = new Map<string, number[]>()
  const insertions = new Map<string, Insertion>()
  const inserted = new Map<string, Position>()
  const origins = new Map<string, Position>()
  for (const id of cardIds) {
    const origin = locate(id)
    if (!origin) return board
    origins.set(id, origin)
    const key = listKey(origin)
    const holes = removed.get(key) ?? []
    holes.push(origin.index)
    removed.set(key, holes)
    const list = boardList(
      destination.columnId,
      destination.laneId ?? origin.laneId,
    )
    const target = listKey(list)
    let group = insertions.get(target)
    if (!group) {
      const count = listCount(board, list)
      if (count === undefined) return board
      group = { list, ids: [], start: place.kind === 'end' ? count : 0 }
      insertions.set(target, group)
    }
    group.ids.push(id)
  }
  const gaps = new Map<string, number[]>()
  for (const [id, holes] of removed) {
    holes.sort((a, b) => a - b)
    gaps.set(
      id,
      holes.map((index, i) => index - i),
    )
  }
  let boundary: number | undefined
  if (place.kind === 'between') {
    if (!insertions.has(listKey(destination))) return board
    const before = place.before === undefined ? undefined : locate(place.before)
    const after = place.after === undefined ? undefined : locate(place.after)
    if (before && sameList(before, destination)) boundary = before.index
    else if (after && sameList(after, destination)) boundary = after.index + 1
    else return board
  }
  for (const [key, group] of insertions) {
    const gap = boundary ?? group.start
    const start = gap - lowerBound(removed.get(key) ?? [], gap)
    insertions.set(key, { ...group, start })
    for (const [offset, id] of group.ids.entries())
      inserted.set(id, { ...group.list, index: start + offset })
  }
  function sourceAt(list: BoardList, index: number) {
    const key = listKey(list)
    const group = insertions.get(key)
    if (group && index >= group.start) {
      const id = group.ids.at(index - group.start)
      if (id !== undefined) return id
      index -= group.ids.length
    }
    return index + lowerBound(gaps.get(key) ?? [], index + 1)
  }
  function sourceRange(list: BoardList, from: number, to: number) {
    const group = insertions.get(listKey(list))
    if (group) {
      const { start, ids } = group
      const end = start + ids.length
      if (from >= start && from < end) from = end
      if (to > start && to <= end) to = start
    }
    if (from >= to) return { first: 0, last: 0 }
    const first = sourceAt(list, from)
    const last = sourceAt(list, to - 1)
    if (typeof first !== 'number' || typeof last !== 'number')
      throw Error('BOARD_RANGE_INCOMPLETE')
    return { first, last: last + 1 }
  }
  return {
    ...projectTotals(board, origins.values(), insertions.values()),
    sourcePosition(position) {
      const i = sourceAt(position, position.index)
      const at =
        typeof i === 'string' ? origins.get(i) : { ...position, index: i }
      if (at) return board.sourcePosition?.(at) ?? at
    },
    sourceRange(list, from, to) {
      const range = sourceRange(list, from, to)
      return board.sourceRange?.(list, range.first, range.last) ?? range
    },
    locateCard(id) {
      const moved = inserted.get(id)
      if (moved) return moved
      const at = board.locateCard(id)
      if (!at) return
      const key = listKey(at)
      const group = insertions.get(key)
      const index = at.index - lowerBound(removed.get(key) ?? [], at.index)
      return {
        ...at,
        index: group && index >= group.start ? index + group.ids.length : index,
      }
    },
    getCard(list, index) {
      const source = sourceAt(list, index)
      if (typeof source === 'number') return board.getCard(list, source)
      const at = origins.get(source)
      return (at && board.getCard(listOf(at), at.index)) ?? cards.get(source)
    },
    onRangeChange(list, from, to) {
      const { first, last } = sourceRange(list, from, to)
      board.onRangeChange(list, first, last)
    },
    async cardIds(list, from, to, signal) {
      const { first, last } = sourceRange(list, from, to)
      const source =
        first < last ? await board.cardIds(list, first, last, signal) : []
      const ids: string[] = []
      for (let index = from; index < to; index++) {
        const at = sourceAt(list, index)
        const id = typeof at === 'string' ? at : source.at(at - first)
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
    const neighbor = place.before ?? place.after
    const edge = neighbor === undefined ? undefined : board.locateCard(neighbor)
    const count = listCount(board, move.to)
    if (
      edge &&
      pending &&
      count !== undefined &&
      (place.after === undefined || pending.has(place.after)) &&
      (place.before === undefined || pending.has(place.before))
    ) {
      // Refusal can remove every known neighbor of the gap.
      outer = placeAt(
        place.before === undefined ? edge.index + 1 : edge.index,
        count,
        (i) => board.getCard(move.to, i)?.id,
        new Set([...pending, ...cardIds]),
        'drop',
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
    const { place, to } = move
    const lost = (id?: string) =>
      id === undefined || !sameList(board.locateCard(id), to)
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
  { cardIds, to, place }: BoardMove,
) {
  const first = cardIds.at(0)
  if (first === undefined) return false
  const at = board.locateCard(first)
  if (!at || !sameList(at, to)) return false
  if (place.kind === 'sorted')
    return cardIds.every((id) => sameList(board.locateCard(id), to))
  if (!cardIds.every((id, i) => board.getCard(to, at.index + i)?.id === id))
    return false
  const end = at.index + cardIds.length
  if (place.kind !== 'between')
    return place.kind === 'start'
      ? at.index === 0
      : end === listCount(board, to)
  return (
    (place.before !== undefined &&
      board.getCard(to, end)?.id === place.before) ||
    (place.after !== undefined &&
      at.index > 0 &&
      board.getCard(to, at.index - 1)?.id === place.after)
  )
}
