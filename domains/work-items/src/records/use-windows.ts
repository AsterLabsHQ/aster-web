import type { BoardList } from '@aster/board'
import { useMessages } from '@aster/i18n/work-items'
import { useAnswer, useWindows, type CancellationSignal } from '@aster/platform'
import { useState } from 'react'
import type {
  RecordGroups,
  RecordListApi,
  RecordMember,
  RecordPart,
  RecordQuestion,
  RecordRow,
  RecordType,
} from '../record/api'
import type { WorkItem, WorkItemRows, WorkItemSchema } from '../types'
import { columnsOf, groupLayout, lanesOf, type GroupRange } from './groups'
import { groupBy, inGroup, laneBy } from './question'

export const windowSize = 100
// A cell shows ten cards at first, and twenty more each time.
const cellSize = 30
type Question = RecordQuestion & {
  readonly revision: string | undefined
  readonly field?: string | undefined
  readonly lane?: string | undefined
}

type Ranges = {
  readonly key: string
  readonly board: ReadonlyMap<string, GroupRange>
  readonly table: GroupRange
  readonly closed: readonly string[]
}
function empty(key: string): Ranges {
  return { key, board: new Map(), table: { start: 0, end: 0 }, closed: [] }
}

function listKey({ columnId, laneId }: BoardList) {
  return JSON.stringify([columnId, laneId])
}

type Source = {
  api: RecordListApi
  type: RecordType
  question: RecordQuestion
  revision: string | undefined
  field: string | undefined
  // Another field that divides the columns.
  lane: string | undefined
  board: boolean
  schema: WorkItemSchema
  members: readonly RecordMember[]
  readOnly: boolean
  opened: string | undefined
  onUnavailable: () => void
  onQuickMissing: () => void
}

// Table rows and board cards are addresses into the same set of windows.
export function useRecordWindows({
  api,
  type,
  question,
  revision,
  field,
  lane,
  board,
  schema,
  members,
  readOnly,
  opened,
  onUnavailable,
  onQuickMissing,
}: Source) {
  const t = useMessages()
  const by = field === undefined ? undefined : groupBy(type, field)
  const across = lane === undefined ? undefined : laneBy(type, lane)
  const name = ['records', question.projectId, type.id]
  const base = { ...question, revision, field, ...(across && { lane }) }
  const size = across ? cellSize : windowSize
  // A 403 or 404 must also mask an already displayed window.
  async function checkView<Value>(
    request: Promise<Value>,
    signal: CancellationSignal,
  ) {
    try {
      return await request
    } catch (error) {
      if (!signal.aborted && error instanceof Error) {
        if (error.message === 'VIEW_UNAVAILABLE') onUnavailable()
        if (error.message === 'VIEW_QUICK_FILTER_GONE') onQuickMissing()
      }
      throw error
    }
  }
  const counts = useAnswer<RecordGroups | null>({
    kind: 'window',
    name: [...name, 'groups', by && base],
    staleTime: 0,
    read: (signal) =>
      by
        ? checkView(
            api.group(question, { groupBy: by, swimlaneBy: across }, signal),
            signal,
          )
        : Promise.resolve(null),
    select: (value) => value,
  })
  const grouped = counts.state === 'ready' ? counts.value : undefined
  const columns =
    grouped && field !== undefined
      ? columnsOf(type, schema, field, members, grouped.groups, t)
      : []
  const lanes =
    grouped && across && lane !== undefined
      ? lanesOf(type, schema, lane, members, grouped, t)
      : undefined
  const key = JSON.stringify([base, board])
  const [ranges, setRanges] = useState(() => empty(key))
  if (ranges.key !== key) setRanges(empty(key))
  const layout = groupLayout(columns, ranges.closed)
  const table = new Map(
    layout
      .ranges(ranges.table.start, ranges.table.end)
      .map((one) => [one.id, one]),
  )
  function section(
    id: string,
    total: number,
    inside: RecordQuestion,
    range: GroupRange = { start: 0, end: 0 },
  ) {
    const { start, end } = range
    return { id, total, question: { ...base, ...inside }, start, end }
  }
  const lists = lanes
    ? columns.flatMap((column) =>
        lanes.flatMap(({ id: laneId, value, counts: cells }) => {
          const count = cells.get(column.id) ?? 0
          return count > 0
            ? [{ list: { columnId: column.id, laneId }, column, value, count }]
            : []
        }),
      )
    : columns.map((column) => ({
        list: { columnId: column.id },
        column,
        value: undefined,
        count: column.count,
      }))
  const sections =
    by &&
    lists.map(({ list, column, value, count }) => {
      const inside = inGroup(question, type, by, column.value)
      const place = listKey(list)
      return section(
        place,
        count,
        across ? inGroup(inside, type, across, value) : inside,
        board ? ranges.board.get(place) : table.get(column.id),
      )
    })
  const list = useWindows<RecordRow, Question, RecordPart>({
    list: name,
    question: base,
    sections,
    size,
    read: (of, offset, signal) =>
      checkView(
        api.query(
          of,
          {
            offset,
            limit: size,
            forBoard: by !== undefined && !readOnly,
          },
          signal,
        ),
        signal,
      ),
    opened,
    place: (of, id, signal) => checkView(api.locate(of, id, signal), signal),
  })
  const total = grouped
    ? grouped.total - grouped.unreadable
    : (list.latest?.total ?? 0)
  function onCards(at: BoardList, start: number, end: number) {
    const place = listKey(at)
    setRanges((current) => {
      if (current.key !== key) return current
      const last = current.board.get(place)
      if (last?.start === start && last.end === end) return current
      if (!last && start === end) return current
      const next = new Map(current.board)
      if (start === end) next.delete(place)
      else next.set(place, { start, end })
      return { ...current, board: next }
    })
  }
  function cardAt(id: string, preferred?: BoardList) {
    if (preferred) {
      const index = list.locate(id, listKey(preferred))
      if (index !== undefined) return { ...preferred, index }
    }
    for (const { list: at } of lists) {
      const index = list.locate(id, listKey(at))
      if (index !== undefined) return { ...at, index }
    }
    return
  }
  function rowAt(id: string) {
    if (!grouped) return list.locate(id)
    for (const { group, index, collapsed } of layout.headings) {
      const offset = list.locate(id, listKey({ columnId: group.id }))
      if (!collapsed && offset !== undefined) return index + offset + 1
    }
    return
  }
  async function slice(start: number, end: number) {
    if (!grouped) return list.range(start, end)
    const rows: RecordRow[] = []
    for (const part of layout.ranges(start, end))
      rows.push(
        ...(await list.range(
          part.start,
          part.end,
          listKey({ columnId: part.id }),
        )),
      )
    return rows
  }
  const layoutRevision = grouped
    ? JSON.stringify([
        list.revision,
        layout.headings.map(({ group, collapsed }) => [
          group.id,
          group.count,
          collapsed,
        ]),
      ])
    : list.revision
  function tableRows(shown: (row: RecordRow) => WorkItem): WorkItemRows {
    return {
      key: list.key,
      revision: layoutRevision,
      rowCount: grouped ? layout.size : total,
      itemCount: total,
      row: (index) => {
        const head = layout.at(index)
        if (head?.index === index) {
          const { group, collapsed } = head
          return {
            kind: 'group',
            id: group.id,
            label: group.title,
            hue: group.hue,
            count: group.count,
            countLabel: t('badgeCount', { count: group.count }),
            collapsed,
          }
        }
        const row = head
          ? list.item(
              index - head.index - 1,
              listKey({ columnId: head.group.id }),
            )
          : list.item(index)
        return (
          row && {
            kind: 'item',
            id: row.id,
            groupId: head?.group.id,
            row: shown(row),
            expanded: false,
            depth: 0,
            expandable: false,
          }
        )
      },
      position: (index) => {
        const head = layout.at(index)
        return head ? head.position + index - head.index : index + 1
      },
      ids: async (start, end) => (await slice(start, end)).map(({ id }) => id),
      locate: rowAt,
      onRangeChange: grouped
        ? (start, end) => {
            setRanges((current) =>
              current.key !== key ||
              (current.table.start === start && current.table.end === end)
                ? current
                : { ...current, table: { start, end } },
            )
          }
        : list.onRangeChange,
      onGroupToggle: (id) => {
        setRanges((current) => ({
          ...current,
          closed: current.closed.includes(id)
            ? current.closed.filter((one) => one !== id)
            : [...current.closed, id],
        }))
      },
    }
  }
  return {
    ...list,
    total,
    grouped,
    columns,
    lanes,
    // The cards of a list on the board, by their place in it.
    card: (at: BoardList, index: number) => list.item(index, listKey(at)),
    cards: (at: BoardList, start: number, end: number) =>
      list.range(start, end, listKey(at)),
    onCards,
    cardAt,
    tableRows,
    rowAt,
    answered: by ? !!grouped : list.shown !== undefined,
    configRevision: grouped?.configRevision ?? list.latest?.configRevision,
    onRetry: by && counts.state === 'failed' ? counts.onRetry : list.onRetry,
  }
}

export type RecordWindows = ReturnType<typeof useRecordWindows>
