import { listOf, listKey } from './lists'
import { activeAt, reconcileActive, type Active } from './model'
import type { BoardList, BoardProps } from './types'

export const firstBatch = 10
export const nextBatch = 20
type Move = { move: { cardIds: readonly string[] } }
export function moveFocus(
  id: string | undefined,
  waiting: readonly { card: { id: string } }[],
  answers: readonly { request: Move }[],
) {
  if (id === undefined) return
  if (answers.some(({ request }) => request.move.cardIds.includes(id)))
    return { id }
  return waiting.find(({ card }) => card.id === id)?.card
}

export function includeCard(
  limits: ReadonlyMap<string, number>,
  at: ReturnType<BoardProps['locateCard']>,
) {
  if (at?.laneId === undefined) return limits
  const key = listKey(at)
  if (at.index < (limits.get(key) ?? firstBatch)) return limits
  return new Map(limits).set(key, at.index + 1)
}

export function shown(
  count: number,
  list: BoardList,
  limits: ReadonlyMap<string, number>,
) {
  return Math.min(count, limits.get(listKey(list)) ?? firstBatch)
}

export function laneHeader(list: BoardList): Active {
  return { ...listOf(list), part: 'lane', index: -1, id: undefined }
}
export function moreButton(list: BoardList): Active {
  return { ...listOf(list), part: 'more', index: -1, id: undefined }
}
export function laneFocusKey(id: string | undefined) {
  return JSON.stringify([id])
}
export function focusKey(at: Active) {
  if (at.part === 'lane') return laneFocusKey(at.laneId)
  if (at.part === 'more')
    return JSON.stringify([at.columnId, at.laneId, 'more'])
  return listKey(at)
}

type Source = Pick<BoardProps, 'columns' | 'lanes' | 'getCard' | 'locateCard'>
type Step =
  Active | { across: BoardList } | { toggle: string } | { page: number }
export function navigation(
  { columns, lanes, getCard, locateCard }: Source,
  limits: ReadonlyMap<string, number>,
) {
  function cell(
    list: BoardList,
    column = columns.find((c) => c.id === list.columnId),
    lane = lanes?.find((l) => l.id === list.laneId),
  ) {
    const count = lane
      ? (lane.counts.get(list.columnId) ?? 0)
      : (column?.count ?? 0)
    const size =
      column?.collapsed === false && lane?.collapsed !== true
        ? lane
          ? shown(count, list, limits)
          : count
        : 0
    return { count, size }
  }
  function at(list: BoardList, i: number, size = cell(list).size): Active {
    if (!size && list.laneId !== undefined) return laneHeader(list)
    const index = Math.min(size - 1, Math.max(0, i))
    return {
      ...listOf(list),
      index,
      id: index < 0 ? undefined : getCard(listOf(list), index)?.id,
    }
  }
  function edge(last: boolean) {
    const cols = last ? [...columns].reverse() : columns
    const first = cols[0]
    if (!first) return
    if (lanes) {
      for (const lane of last ? [...lanes].reverse() : lanes) {
        if (lane.collapsed) continue
        for (const c of cols) {
          const list = { laneId: lane.id, columnId: c.id }
          const { size } = cell(list, c, lane)
          if (size) return at(list, last ? Infinity : 0, size)
        }
      }
      const lane = lanes.at(last ? -1 : 0)
      if (lane) return laneHeader({ columnId: first.id, laneId: lane.id })
    }
    return activeAt(first, last ? first.count - 1 : 0, getCard)
  }
  function reconcile(previous: Active | undefined): Active | undefined {
    if (!lanes)
      return reconcileActive(previous, columns, getCard, (id) =>
        locateCard(id, previous),
      )
    if (!previous || !columns.some((c) => c.id === previous.columnId))
      return edge(false)
    const found =
      previous.id === undefined ? undefined : locateCard(previous.id)
    if (found && found.index < cell(found).size)
      return { ...found, id: previous.id }
    if (previous.laneId === undefined) {
      if (cell(previous).size && lanes.length) return edge(false)
      return previous
    }
    if (!lanes.some((l) => l.id === previous.laneId)) return edge(false)
    if (previous.part === 'lane') return previous
    const { count, size } = cell(previous)
    if (previous.part === 'more' && size && count > size) return previous
    return at(previous, previous.part === 'more' ? Infinity : previous.index)
  }
  function step(
    active: Active,
    key: string,
    ctrl = false,
    shift = false,
  ): Step | undefined {
    const { columnId, laneId, index, part } = active
    if (ctrl && (key === 'Home' || key === 'End')) return edge(key === 'End')
    const row = lanes?.findIndex((l) => l.id === laneId) ?? -1
    const lane = lanes?.at(row)
    const { size, count } = cell(active)
    const down = key === 'ArrowDown'
    switch (key) {
      case 'Home':
      case 'End':
        return at(active, key === 'End' ? Infinity : 0, size)
      case 'PageDown':
      case 'PageUp':
        if (part === 'lane' || (part === 'more' && key === 'PageDown'))
          return step(active, key === 'PageDown' ? 'ArrowDown' : 'ArrowUp')
        return { page: key === 'PageDown' ? 1 : -1 }
      case 'ArrowLeft':
      case 'ArrowRight': {
        const right = key === 'ArrowRight'
        if (part === 'lane' && lane)
          return right === lane.collapsed ? { toggle: lane.id } : active
        const d = right ? 1 : -1
        for (
          let i = columns.findIndex((c) => c.id === columnId) + d;
          i >= 0 && i < columns.length;
          i += d
        ) {
          const other = columns.at(i)
          if (!other) break
          if (other.collapsed || !other.count)
            return activeAt(other, 0, getCard)
          if (lanes && laneId === undefined) {
            const first = lanes.find(
              (l) => !l.collapsed && (l.counts.get(other.id) ?? 0) > 0,
            )
            if (first) return at({ columnId: other.id, laneId: first.id }, 0)
            continue
          }
          const list = { ...listOf(active), columnId: other.id }
          if (cell(list, other, lane).size) return { across: list }
        }
        return
      }
      case 'ArrowDown':
      case 'ArrowUp': {
        const next = index + (down ? 1 : -1)
        if (shift || !lanes) return index < 0 ? active : at(active, next)
        if (part === 'more' && !down) return at(active, size - 1)
        if (index >= 0) {
          if (!down && !index) return laneHeader(active)
          if (next < size) return at(active, next)
          if (size < count) return moreButton(active)
        }
        if (part === 'lane' && down && size) return at(active, 0)
        const i = row + (down ? 1 : -1)
        const other = i >= 0 ? lanes.at(i) : undefined
        if (!other) return active
        const list = { columnId, laneId: other.id }
        if (down) return laneHeader(list)
        return at(list, Infinity)
      }
      case 'Enter':
      case ' ':
        if (part === 'lane' && lane) return { toggle: lane.id }
        return
    }
  }
  function opened(id: string | undefined): Active | undefined {
    if (id === undefined) return
    const found = locateCard(id)
    if (!found) return
    const column = columns.find((c) => c.id === found.columnId)
    if (!column) return
    if (lanes?.find((lane) => lane.id === found.laneId)?.collapsed === true)
      return laneHeader(found)
    if (column.collapsed) return { columnId: column.id, index: -1, id }
    return { ...found, id }
  }
  return { at, cell, reconcile, step, opened }
}
