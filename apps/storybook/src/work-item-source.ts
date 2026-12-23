import type { BoardList, BoardMove } from '@aster/board'
import type { DisplayRow, GridSelection } from '@aster/grid'
import { useMessages } from '@aster/i18n/stories'
import type { FlowNode } from '@aster/node-flow'
import { addDays, type ActivityEntry } from '@aster/ui'
import type { ViewQuery } from '@aster/view-query'
import type {
  WorkItem,
  WorkItemChange,
  WorkItemComment,
  WorkItemSchema,
  WorkItemsSource,
  WorkItemType,
  WorkItemView,
  WorkItemGroup,
} from '@aster/work-items'
import { useEffect, useMemo, useState } from 'react'
import { useDateConfig } from './date-examples'
import type { FormArgs } from './form-examples'
import { people as team } from './people'
import {
  boardResult,
  orderRows,
  evaluate,
  requestPeople,
  requestSetting,
  type WorkItem as Row,
} from './view-query-server'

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

// A new item gets the value of the column and the lane that it starts in.
function valueOf(
  field: string | undefined,
  groups: readonly WorkItemGroup[] | undefined,
  id: string | undefined,
): Partial<WorkItem> {
  const blank = groups?.find((group) => group.id === id)?.blank
  if (id === undefined || blank !== false) return {}
  switch (field) {
    case 'status':
      return { status: id }
    case 'priority':
      return { priority: id }
    case 'owner':
      return { owner: id }
    case undefined:
    default:
      return {}
  }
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

function toRow(item: WorkItem): Row {
  return {
    id: item.id,
    key: item.key,
    title: item.title,
    status: [item.status],
    priority: item.priority === undefined ? [] : [item.priority],
    owner: item.owner === undefined ? [] : [item.owner],
    labels: item.labels,
    start: item.start,
    due: item.due,
    estimate: item.estimate,
  }
}

function fromRow(item: WorkItem, row: Row): WorkItem {
  return {
    ...item,
    status: row.status[0] ?? item.status,
    priority: row.priority?.[0],
    owner: row.owner[0],
    labels: row.labels,
    due: row.due,
    estimate: row.estimate,
  }
}

function useSchema() {
  const t = useMessages()
  const [schema] = useState(() => {
    const people = team.map(({ id, name, kind }) => ({
      kind: 'person' as const,
      id,
      label: t(name),
      agent: kind === 'agent',
    }))
    return {
      people,
      schema: {
        statuses: [
          { id: 'planned', label: t('gridPlanned'), hue: 'gray', done: false },
          {
            id: 'active',
            label: t('gridInProgress'),
            hue: 'blue',
            done: false,
          },
          { id: 'review', label: t('gridReview'), hue: 'purple', done: false },
          {
            id: 'blocked',
            label: t('gridBlocked'),
            hue: 'orange',
            done: false,
          },
          {
            id: 'done',
            label: t('gridDone'),
            hue: 'green',
            variant: 'solid',
            done: true,
          },
        ],
        priorities: [
          { id: 'high', label: t('gridHigh'), hue: 'red' },
          { id: 'medium', label: t('gridMedium'), hue: 'orange' },
          { id: 'low', label: t('gridLow'), hue: 'gray' },
        ],
        labels: [
          { id: 'web', label: t('gridWeb'), hue: 'blue' },
          { id: 'mobile', label: t('gridMobile'), hue: 'orange' },
          { id: 'ux', label: t('gridUX'), hue: 'purple' },
          { id: 'platform', label: t('gridPlatform'), hue: 'teal' },
        ],
        people: {
          me: people[0]?.id ?? '',
          find: (id) => people.find((person) => person.id === id),
          search: (query, signal) => requestPeople(people, query, signal),
          resolve: (names) =>
            Promise.resolve(
              new Map(
                names.flatMap((name) =>
                  people
                    .filter(({ label }) => label === name)
                    .map((person) => [name, person] as const),
                ),
              ),
            ),
        },
      } satisfies WorkItemSchema,
    }
  })
  return schema
}

function useItems(
  type: WorkItemType,
  schema: WorkItemSchema,
  people: readonly { readonly id: string }[],
  today: ReturnType<typeof useDateConfig>['today'],
) {
  const t = useMessages()
  return useState(() => {
    const titles = [
      t('gridReports'),
      t('gridDashboard'),
      t('gridExport'),
      t('boardSync'),
      t('gridSearch'),
      t('gridFilters'),
      t('gridAccess'),
      t('gridShortcuts'),
      t('gridPlan'),
      t('gridDigest'),
      t('gridLocales'),
      t('gridInvite'),
      t('boardTitle'),
      t('gridCharts'),
      t('gridRoles'),
      t('gridDefaults'),
      t('boardLongTitle'),
    ]
    return Array.from({ length: 68 }, (_, i): WorkItem => {
      const id = String(1001 + i)
      const status = schema.statuses.at((i * 7) % 5)?.id ?? 'planned'
      const start = addDays(today, ((i * 11) % 29) - 20)
      return {
        id,
        key: t('gridRecord', { id }),
        type,
        title: titles.at(i % titles.length) ?? t('gridPlan'),
        description: i % 5 === 4 ? '' : t('drawerDescription'),
        status,
        priority: schema.priorities.at((i * 5) % 4)?.id,
        owner: i % 6 === 5 ? undefined : people.at((i * 3) % 5)?.id,
        labels: schema.labels
          .filter((_, bit) => ((i * 3) & (1 << bit)) !== 0)
          .slice(0, 2)
          .map((label) => label.id),
        start: i % 9 === 8 ? undefined : start,
        due: i % 9 === 8 ? undefined : addDays(start, 2 + ((i * 5) % 11)),
        estimate: i % 7 === 6 ? undefined : String(((i * 5) % 32) + 4),
      }
    })
  })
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
  const { schema, people } = useSchema()
  const [items, setItems] = useItems(type, schema, people, today)
  const [view, setView] = useState(initial.view)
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
    priorities: schema.priorities,
    labels: schema.labels,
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
  const positions = useMemo(() => {
    let items = 0
    let hidden = 0
    return shown.map((row) => {
      if (row.kind === 'item') items++
      else if (row.collapsed) hidden += row.count
      return items + hidden
    })
  }, [shown])
  function patched(
    current: readonly WorkItem[],
    changes: readonly WorkItemChange[],
  ) {
    const patches = new Map(changes.map(({ id, patch }) => [id, patch]))
    return current.map((item) => ({ ...item, ...patches.get(item.id) }))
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
        return item ? [fromRow(item, row)] : []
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
  function onCreate({ columnId, laneId }: Partial<BoardList>) {
    const id = String(1001 + items.length)
    const item: WorkItem = {
      id,
      key: t('gridRecord', { id }),
      type,
      title: t('itemsUntitled'),
      description: '',
      status: 'planned',
      labels: [],
      ...valueOf(result.board.field, result.board.columns, columnId),
      ...valueOf(result.board.laneField, result.board.lanes, laneId),
    }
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
    const {
      stage = stageOf(item.status),
      following,
      comments,
      draft,
    } = discussions.get(id) ?? untouched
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
      activity: [started],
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
    onChange,
    onBulkChange,
    onCreate,
    detail: item && detailOf(item),
    onOpen: setOpened,
  }
}
