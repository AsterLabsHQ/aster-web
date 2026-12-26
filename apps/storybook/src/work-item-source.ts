import type { BoardList, BoardMove } from '@aster/board'
import type { DisplayRow, GridSelection } from '@aster/grid'
import { useMessages } from '@aster/i18n/stories'
import type { FlowNode } from '@aster/node-flow'
import { compareDates, type ActivityEntry, type CalendarDate } from '@aster/ui'
import type { ViewQuery } from '@aster/view-query'
import type {
  WorkItem,
  WorkItemChange,
  WorkItemComment,
  WorkItemField,
  WorkItemSchema,
  WorkItemsSource,
  WorkItemStart,
  WorkItemType,
  WorkItemValue,
  WorkItemView,
} from '@aster/work-items'
import { useEffect, useMemo, useState } from 'react'
import { useDateConfig } from './date-examples'
import type { FormArgs } from './form-examples'
import { people as team } from './people'
import {
  boardResult,
  cell,
  orderRows,
  evaluate,
  requestSetting,
  type OtherField,
  type WorkItem as Row,
} from './view-query-server'
import { useItems, useSchema } from './work-item-schema'

type Discussion = {
  readonly stage?: number
  readonly following: boolean
  readonly comments: readonly WorkItemComment[]
  readonly draft: string
}
const untouched: Discussion = {
  following: false,
  comments: [],
  draft: '',
}

function stageOf(status: string) {
  switch (status) {
    case 'planned':
      return 0
    case 'review':
      return 2
    case 'done':
      return 6
    default:
      return 3
  }
}

// The server names each end of a range on its own.
function toRow(item: WorkItem): Row {
  const other = new Map<string, string | readonly string[] | CalendarDate>()
  for (const [id, value] of item.values) {
    switch (value.kind) {
      case 'text':
        other.set(id, value.text)
        break
      case 'ids':
      case 'files':
        other.set(id, value.ids)
        break
      case 'flag':
        other.set(id, [value.on ? 'on' : 'off'])
        break
      case 'dates':
        // A field with one date goes by its own name.
        if (value.start) {
          other.set(id, value.start)
          other.set(id + '.start', value.start)
        }
        if (value.end) other.set(id + '.end', value.end)
    }
  }
  return {
    id: item.id,
    key: item.key,
    title: item.title,
    status: [item.status],
    owner: idsIn(item, 'owner'),
    priority: idsIn(item, 'priority'),
    labels: idsIn(item, 'labels'),
    estimate: textIn(item, 'estimate'),
    other,
  }
}

function isDay(value: ReturnType<typeof cell>): value is CalendarDate {
  return typeof value === 'object' && 'year' in value
}

// Takes over the value of a group that an item moved to.
function moved(
  item: WorkItem,
  row: Row,
  fields: readonly WorkItemField[],
  group: string | undefined,
): WorkItem {
  if (group === undefined) return item
  const status = row.status[0] ?? item.status
  if (group === 'status') return { ...item, status }
  const [id = group, part] = group.split('.')
  const kind = fields.find((field) => field.id === id)?.type.kind
  const value = cell(row, group)
  const values = new Map(item.values)
  const day = isDay(value) ? value : undefined
  if (part !== undefined || day) {
    const old = values.get(id)
    const range = {
      ...(old?.kind === 'dates' && old),
      [part ?? 'start']: day,
    }
    // The start comes along, so no range ends before it starts.
    const { end } = range
    const start =
      range.start && end && compareDates(range.start, end) > 0
        ? end
        : range.start
    if (start || end) values.set(id, { kind: 'dates', start, end })
    else values.delete(id)
  } else if (isDay(value) || value === undefined || value.length === 0)
    values.delete(id)
  else if (typeof value === 'string')
    values.set(id, { kind: 'text', text: value })
  else if (kind === 'flag')
    values.set(id, { kind: 'flag', on: value[0] === 'on' })
  else values.set(id, { kind: 'ids', ids: value })
  return { ...item, values }
}

function kindsOf(
  { fields }: WorkItemSchema,
  { on, off }: { on: string; off: string },
) {
  const kinds = new Map<string, OtherField>()
  for (const { id, type } of fields) {
    if (type.kind === 'number') kinds.set(id, { kind: 'number' })
    if (type.kind === 'options')
      kinds.set(id, {
        kind: 'options',
        multiple: type.multiple,
        choices: type.options,
      })
    if (type.kind === 'flag')
      kinds.set(id, {
        kind: 'options',
        multiple: false,
        choices: [
          { id: 'on', label: on },
          { id: 'off', label: off },
        ],
      })
  }
  return kinds
}

function optionsOf({ fields }: WorkItemSchema, id: string) {
  const type = fields.find((field) => field.id === id)?.type
  return type?.kind === 'options' ? type.options : []
}

function idsIn(item: WorkItem, field: string) {
  const value = item.values.get(field)
  return value?.kind === 'ids' ? value.ids : []
}

function textIn(item: WorkItem, field: string) {
  const value = item.values.get(field)
  return value?.kind === 'text' ? value.text : undefined
}

function computePositions(shown: readonly DisplayRow<WorkItem>[]) {
  let items = 0
  let hidden = 0
  const result: number[] = []
  for (const row of shown) {
    if (row.kind === 'item') items++
    else if (row.collapsed) hidden += row.count
    result.push(items + hidden)
  }
  return result
}
// A small server: it answers after a pause and refuses the title “fail”.
export function useWorkItemSource(
  locale: FormArgs['locale'],
  type: WorkItemType,
  initial: { view: WorkItemView; group: readonly string[] },
): WorkItemsSource {
  const t = useMessages()
  const dates = useDateConfig(locale)
  const { today, weekStartsOn, calendar } = dates
  const { schema, people } = useSchema(type)
  const [items, setItems] = useItems(type, schema, people, today)
  const [view, setView] = useState(initial.view)
  const [display, setDisplay] = useState<WorkItemsSource['display']>({})
  const [query, setQuery] = useState<ViewQuery>({
    text: '',
    filter: { match: 'all', items: [] },
    sort: [],
    group: initial.group,
  })
  const [context] = useState(() => ({
    today,
    weekStartsOn,
    locale,
    me: schema.people.me,
    people,
    statuses: schema.statuses,
    priorities: optionsOf(schema, 'priority'),
    labels: optionsOf(schema, 'labels'),
    other: kindsOf(schema, {
      on: t('itemsYes'),
      off: t('itemsNo'),
    }),
    blank: t('gridBlank'),
    countLabel: (count: number) => t('gridItems', { count }),
    joinLabels: (first: string, second: string) =>
      t('viewValues', { first, second }),
  }))
  // The answered query and the items as the server saw them then.
  const [answer, setAnswer] = useState({ query, items, version: 0 })
  const [opened, setOpened] = useState<string>()
  const [discussions, setDiscussions] = useState<
    ReadonlyMap<string, Discussion>
  >(new Map())
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set())
  useEffect(() => {
    if (answer.query === query) return
    return requestSetting(false, () => {
      setCollapsed(new Set())
      setAnswer({ query, items, version: answer.version + 1 })
    })
  }, [query, items, answer])
  const byId = useMemo(
    () => new Map(items.map((item) => [item.id, item])),
    [items],
  )
  const key = JSON.stringify(answer.query)
  const result = useMemo(() => {
    const rows = answer.items.map(toRow)
    const found = evaluate(rows, answer.query, context)
    const { rows: ordered } = orderRows(found, answer.query, context)
    const board = boardResult(rows, answer.query, context)
    const positions = new Map<string, BoardList & { index: number }>()
    board.locate(new Set(found.map((row) => row.id)), (list, index, row) => {
      positions.set(row.id, { ...list, index })
    })
    return { ordered, board, positions, itemCount: found.length }
  }, [answer, context])
  const shown = useMemo(() => {
    const output: DisplayRow<WorkItem>[] = []
    let hidden: number | undefined
    for (const row of result.ordered) {
      if (row.kind === 'item') {
        const item = byId.get(row.id)
        if (hidden === undefined && item) output.push({ ...row, row: item })
        continue
      }
      const depth = row.depth ?? 0
      if (hidden !== undefined && depth > hidden) continue
      hidden = collapsed.has(row.id) ? depth : undefined
      output.push({ ...row, collapsed: hidden !== undefined })
    }
    return output
  }, [result, byId, collapsed])
  const positions = useMemo(() => computePositions(shown), [shown])
  function patched(
    current: readonly WorkItem[],
    changes: readonly WorkItemChange[],
  ) {
    const patches = new Map(changes.map(({ id, patch }) => [id, patch]))
    return current.map((item) => {
      const patch = patches.get(item.id)
      if (!patch) return item
      const values = new Map(item.values)
      for (const [id, value] of patch.values ?? []) {
        if (value) values.set(id, value)
        else values.delete(id)
      }
      return { ...item, ...patch, values }
    })
  }
  function onChange(changes: readonly WorkItemChange[]) {
    const before = items.filter(({ id }) =>
      changes.some((change) => change.id === id),
    )
    const refused = changes.some(({ patch }) => patch.title === 'fail')
    setItems((current) => patched(current, changes))
    return new Promise<string | undefined>((resolve) => {
      requestSetting(false, () => {
        if (refused) {
          setItems((current) =>
            current.map(
              (item) => before.find(({ id }) => id === item.id) ?? item,
            ),
          )
          resolve(t('itemsRefused'))
          return
        }
        setAnswer((current) => ({
          ...current,
          items: patched(current.items, changes),
          version: current.version + 1,
        }))
        resolve(undefined)
      })
    })
  }
  function onBulkChange(
    selection: GridSelection,
    patch: WorkItemChange['patch'],
  ) {
    const ids =
      selection.mode === 'some'
        ? [...selection.ids]
        : result.ordered.flatMap((row) =>
            row.kind === 'item' && !selection.except.has(row.id)
              ? [row.id]
              : [],
          )
    return onChange(ids.map((id) => ({ id, patch })))
  }
  function onMove(
    move: BoardMove,
    settle: (result: 'accepted' | 'refused') => void,
  ) {
    requestSetting(false, () => {
      const rows = result.board.move(move)
      if (typeof rows === 'string') {
        settle('refused')
        return
      }
      const next = rows.flatMap((row) => {
        const item = byId.get(row.id)
        if (!item) return []
        if (!move.cardIds.includes(item.id)) return [item]
        return [
          [result.board.field, result.board.laneField].reduce(
            (one, group) => moved(one, row, schema.fields, group),
            item,
          ),
        ]
      })
      setItems(next)
      setAnswer((current) => ({
        ...current,
        items: next,
        version: current.version + 1,
      }))
      settle('accepted')
    })
  }
  function onCreate({ day, ...list }: WorkItemStart) {
    const id = String(1001 + items.length)
    const { schedule } = schema.roles
    const blank: WorkItem = {
      id,
      key: t('gridRecord', { id }),
      type,
      title: t('itemsUntitled'),
      status: 'planned',
      // A required field starts with its last option, or with this person.
      values: new Map(
        schema.fields.flatMap(
          ({ id, type, required }): [string, WorkItemValue][] => {
            if (day && id === schedule)
              return [[id, { kind: 'dates', start: day, end: day }]]
            if (required !== true) return []
            const first =
              type.kind === 'options'
                ? type.options.at(-1)?.id
                : type.kind === 'person'
                  ? schema.people.me
                  : undefined
            return first === undefined
              ? []
              : [[id, { kind: 'ids', ids: [first] }]]
          },
        ),
      ),
    }
    // It gets the values of the column and the lane that it starts in.
    const { field, laneField, place } = result.board
    const row = place(toRow(blank), list)
    const item = [
      list.columnId === undefined ? undefined : field,
      list.laneId === undefined ? undefined : laneField,
    ].reduce((one, group) => moved(one, row, schema.fields, group), blank)
    const next = [item, ...items]
    setItems(next)
    setAnswer((current) => ({
      ...current,
      items: next,
      version: current.version + 1,
    }))
    setOpened(id)
  }
  const item = opened === undefined ? undefined : byId.get(opened)
  function discuss(
    id: string,
    change: (old: Discussion) => Partial<Discussion>,
  ) {
    setDiscussions((all) => {
      const old = all.get(id) ?? untouched
      return new Map(all).set(id, { ...old, ...change(old) })
    })
  }
  function detailOf(item: WorkItem): WorkItemsSource['detail'] {
    const { id } = item
    const discussion = discussions.get(id) ?? untouched
    const stage = discussion.stage ?? stageOf(item.status)
    const { following, comments, draft } = discussion
    const stages = [
      t('flowDraft'),
      t('flowDesign'),
      t('flowVisual'),
      t('flowDevelopment'),
      t('flowTesting'),
      t('flowRelease'),
    ]
    const nodes = stages.map((name, i): FlowNode => ({
      id: String(i),
      name,
      state: i < stage ? 'completed' : i === stage ? 'active' : 'pending',
      stateText:
        i < stage
          ? t('flowCompleted')
          : i === stage
            ? t('gridInProgress')
            : t('flowPending'),
      hue: 'blue',
      milestone: i === stages.length - 1,
    }))
    const started: ActivityEntry = {
      kind: 'change',
      id: 'started',
      icon: 'RefreshCw',
      actor: {
        kind: 'member',
        memberId: people[0]?.id ?? '',
        name: t('gridPersonA'),
      },
      text: t('drawerActivity'),
      time: { text: t('activityYesterday'), full: t('activityFull7') },
    }
    const author = schema.people.find(schema.people.me)
    return {
      item,
      workflow: {
        nodes,
        edges: nodes.slice(1).map(({ id }, i) => ({ from: String(i), to: id })),
        current: String(Math.min(stage, stages.length - 1)),
        onComplete: () => {
          discuss(id, () => ({ stage: stage + 1 }))
          if (stage === stages.length - 1)
            void onChange([{ id, patch: { status: 'done' } }])
        },
      },
      following,
      onFollowingChange: (next) => {
        discuss(id, () => ({ following: next }))
      },
      activity: {
        entries: [
          started,
          ...comments.map((comment) => ({
            kind: 'comment' as const,
            comment,
          })),
        ],
      },
      comments,
      mentions: team.map(({ id, name, kind, team }) => ({
        id,
        name: t(name),
        kind,
        detail: t(team),
      })),
      draft,
      onDraftChange: (text) => {
        discuss(id, () => ({ draft: text }))
      },
      onComment: ({ text }) => {
        if (!author) return
        discuss(id, (old) => ({
          comments: [
            ...old.comments,
            {
              id: String(old.comments.length),
              author,
              text,
              edited: false,
              actions: ['update'],
              time: { text: t('activityJustNow'), full: t('activityFull12') },
            },
          ],
        }))
      },
      onCorrect: (comment, { text }) => {
        discuss(id, (old) => ({
          comments: old.comments.map((one) =>
            one.id === comment ? { ...one, text, edited: true } : one,
          ),
        }))
        return Promise.resolve(undefined)
      },
    }
  }
  return {
    locale,
    today,
    calendar,
    schema,
    view,
    onViewChange: setView,
    display,
    onDisplayChange: setDisplay,
    query,
    onQueryChange: setQuery,
    busy: query !== answer.query,
    rows: {
      key,
      revision: JSON.stringify([answer.version, [...collapsed]]),
      rowCount: shown.length,
      itemCount: result.itemCount,
      row: (index) => shown.at(index),
      position: (index) => positions.at(index) ?? index + 1,
      ids: (start, end) =>
        Promise.resolve(
          shown
            .slice(start, end)
            .flatMap((row) => (row.kind === 'item' ? [row.id] : [])),
        ),
      locate: (id) => {
        const index = shown.findIndex((row) => row.id === id)
        return index < 0 ? undefined : index
      },
      onRangeChange: () => undefined,
      onGroupToggle: (id) => {
        const next = new Set(collapsed)
        if (!next.delete(id)) next.add(id)
        setCollapsed(next)
      },
    },
    board: {
      key,
      field: result.board.field,
      laneField: result.board.laneField,
      columns: result.board.columns,
      lanes: result.board.lanes,
      item: (list, index) => {
        const [row] = result.board.read(list, index, index + 1)
        return row && byId.get(row.id)
      },
      ids: result.board.cardIds,
      locate: (id) => result.positions.get(id),
      onRangeChange: () => undefined,
      targets: (_, signal) =>
        result.board.targets(
          {
            forbidden: t('boardForbidden'),
            unavailable: t('boardUnavailable'),
          },
          signal,
        ),
      onMove,
    },
    days: {
      items: result.ordered.flatMap((row) =>
        row.kind === 'item' ? (byId.get(row.id) ?? []) : [],
      ),
      loading: query !== answer.query,
      onRangeChange: () => undefined,
    },
    onChange,
    onBulkChange,
    onCreate,
    detail: item && detailOf(item),
    onOpen: setOpened,
  }
}
