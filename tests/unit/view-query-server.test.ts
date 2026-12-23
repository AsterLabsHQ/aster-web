import { expect, it, vi } from 'vitest'
import type {
  FilterCondition,
  FilterPeriod,
} from '../../packages/view-query/src/model'
import {
  boardListKey,
  boardRequests,
  boardResult,
  evaluate,
  locateCard,
  orderRows,
  requestRows,
  requestPeople,
  type WorkItem,
} from '../../apps/storybook/src/view-query-server'

const today = { year: 2026, month: 12, day: 20 }
const context = {
  today,
  weekStartsOn: 1,
  me: 'maya',
  locale: 'en',
  statuses: [
    { id: 'done', label: 'Done' },
    { id: 'active', label: 'Active' },
  ],
  labels: [
    { id: 'b', label: 'Beta' },
    { id: 'a', label: 'Alpha' },
  ],
  people: [
    { id: 'maya', label: 'Anne' },
    { id: 'leo', label: 'Ben' },
  ],
  blank: 'None',
  joinLabels: (a: string, b: string) => a + ', ' + b,
  countLabel: (n: number) => String(n),
} as const
const tomorrow = { ...today, day: 21 }
const sample: WorkItem = {
  id: '1',
  key: 'WEB-1',
  title: 'Release plan',
  status: ['active'],
  owner: ['maya'],
  estimate: '9007199254740992.01',
  due: today,
  labels: ['a', 'b'],
}
const other: WorkItem = {
  id: '2',
  key: 'WEB-2',
  title: 'Notes',
  status: ['done'],
  owner: ['leo'],
  estimate: '9007199254740992',
  due: tomorrow,
  labels: ['b'],
}
const empty: WorkItem = {
  id: '3',
  key: 'WEB-3',
  title: '',
  status: [],
  owner: [],
  labels: [],
}
const rows = [sample, other, empty]
const id = 'criterion'
const title = { id, fieldId: 'title' }
const estimate = { id, fieldId: 'estimate', number: '9007199254740992.010' }
const due = { id, fieldId: 'due', day: { kind: 'today' } } as const
const labels = {
  id,
  fieldId: 'labels',
  values: [{ kind: 'id', id: 'a' }],
} as const

function select(condition: FilterCondition) {
  return evaluate(
    rows,
    { text: '', filter: { match: 'all', items: [condition] } },
    context,
  )
}

const cases: [FilterCondition, WorkItem[]][] = [
  [{ ...title, operator: 'empty' }, [empty]],
  [{ ...title, operator: 'notEmpty' }, [sample, other]],
  [{ ...title, operator: 'contains', text: 'PLAN' }, [sample]],
  [{ ...title, operator: 'notContains', text: 'PLAN' }, [other, empty]],
  [{ ...title, operator: 'is', text: 'Release plan' }, [sample]],
  [{ ...title, operator: 'isNot', text: 'Release plan' }, [other, empty]],
  [{ ...estimate, operator: 'eq' }, [sample]],
  [{ ...estimate, operator: 'ne' }, [other, empty]],
  [{ ...estimate, operator: 'lt' }, [other]],
  [{ ...estimate, operator: 'lte' }, [sample, other]],
  [{ ...estimate, operator: 'gt', number: other.estimate ?? '' }, [sample]],
  [{ ...estimate, operator: 'gte' }, [sample]],
  [{ ...labels, operator: 'anyOf' }, [sample]],
  [{ ...labels, operator: 'noneOf' }, [other, empty]],
  [
    {
      ...labels,
      operator: 'allOf',
      values: [...labels.values, { kind: 'id', id: 'b' }],
    },
    [sample],
  ],
  [
    { id, fieldId: 'owner', operator: 'anyOf', values: [{ kind: 'me' }] },
    [sample],
  ],
  [{ ...due, operator: 'on' }, [sample]],
  [
    { ...due, operator: 'before', day: { kind: 'date', date: tomorrow } },
    [sample],
  ],
  [{ ...due, operator: 'after' }, [other]],
  [
    { id, fieldId: 'due', operator: 'between', start: today, end: tomorrow },
    [sample, other],
  ],
  [
    {
      id,
      fieldId: 'due',
      operator: 'within',
      period: { kind: 'next', days: 2 },
    },
    [sample, other],
  ],
]

it.each(cases)('evaluates %j and empty cells', (condition, expected) => {
  expect(select(condition)).toEqual(expected)
})

it('uses the calendar week boundary and includes today in rolling periods', () => {
  function between(period: FilterPeriod) {
    return select({ id, fieldId: 'due', operator: 'within', period })
  }
  expect(between({ kind: 'last', days: 1 })).toEqual([sample])
  expect(between({ kind: 'next', days: 1 })).toEqual([sample])
  expect(between({ kind: 'calendar', unit: 'week', offset: 1 })).toEqual([
    other,
  ])
  expect(between({ kind: 'calendar', unit: 'month', offset: 0 })).toEqual([
    sample,
    other,
  ])
  const condition: FilterCondition = {
    id,
    fieldId: 'due',
    operator: 'within',
    period: { kind: 'calendar', unit: 'week', offset: 0 },
  }
  expect(select(condition)).toEqual([sample])
  expect(
    evaluate(
      rows,
      { filter: { match: 'all', items: [condition] }, text: '' },
      { ...context, weekStartsOn: 0 },
    ),
  ).toEqual([sample, other])
})

it('combines nested matches with partial title or key searches', () => {
  const conditions: FilterCondition[] = [
    { ...title, operator: 'contains', text: 'plan' },
    { ...labels, id: 'label', operator: 'noneOf' },
  ]
  const group = { id: 'group', match: 'any', conditions } as const
  const present = {
    id: 'present',
    fieldId: 'status',
    operator: 'notEmpty',
  } as const
  const filter = { match: 'all', items: [group, present] } as const
  expect(evaluate(rows, { filter, text: 'web-' }, context)).toEqual([
    sample,
    other,
  ])
  expect(evaluate(rows, { filter, text: '-2' }, context)).toEqual([other])
  expect(evaluate(rows, { filter, text: 'release' }, context)).toEqual([sample])
  expect(
    evaluate(
      rows,
      {
        filter: {
          match: 'any',
          items: [
            { ...group, match: 'all' },
            { ...title, operator: 'empty' },
          ],
        },
        text: '',
      },
      context,
    ),
  ).toEqual([empty])
})

it('only returns the live request after 400 ms', () => {
  vi.useFakeTimers()
  try {
    const receive = vi.fn()
    const query = {
      text: 'plan',
      sort: [],
      group: [],
      filter: { match: 'all', items: [] },
    } as const
    const cancel = requestRows(rows, query, context, receive)
    cancel()
    requestRows(rows, { ...query, text: 'notes' }, context, receive)
    vi.advanceTimersByTime(399)
    expect(receive).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(receive).toHaveBeenCalledExactlyOnceWith({
      itemCount: 1,
      rows: [
        {
          kind: 'item',
          id: other.id,
          row: other,
          depth: 0,
          expanded: false,
          expandable: false,
        },
      ],
    })
  } finally {
    vi.useRealTimers()
  }
})

it.each([
  ['status', '21'],
  ['owner', '12'],
  ['estimate', '21'],
  ['title', '21'],
  ['due', '12'],
] as const)(
  'orders %s with empty cells last in either direction',
  (fieldId, expected) => {
    function ids(direction: 'ascending' | 'descending') {
      return orderRows(
        rows,
        { sort: [{ fieldId, direction }], group: [] },
        context,
      )
        .rows.map((row) => row.id)
        .join('')
    }
    expect(ids('ascending')).toBe(expected + '3')
    expect(ids('descending')).toBe(expected.split('').reverse().join('') + '3')
  },
)

it('orders ties by the next sort and keeps source order on a full tie', () => {
  const same = { ...other, id: '4', owner: sample.owner, status: sample.status }
  const duplicate = { ...same, id: '5' }
  const source = [sample, same, empty, other, duplicate]
  const sort = [
    { fieldId: 'status', direction: 'descending' },
    { fieldId: 'owner', direction: 'descending' },
    { fieldId: 'estimate', direction: 'ascending' },
  ] as const
  expect(
    orderRows(source, { sort, group: [] }, context).rows.map((r) => r.id),
  ).toEqual(['4', '5', '1', '2', '3'])
  expect(source[0]).toBe(sample)
})

it('orders three levels by the field, counts descendants and sorts inside leaves', () => {
  const extra = { ...sample, id: '4', estimate: '-3' }
  const nested = orderRows(
    [...rows, extra],
    {
      group: ['status', 'owner', 'due'],
      sort: [{ fieldId: 'estimate', direction: 'ascending' }],
    },
    context,
  )
  expect(nested.itemCount).toBe(4)
  expect(
    nested.rows.map((row) =>
      row.kind === 'item' ? row.id : [row.depth, row.label, row.count],
    ),
  ).toEqual([
    [0, 'Done', 1],
    [1, 'Ben', 1],
    [2, '2026-12-21', 1],
    '2',
    [0, 'Active', 2],
    [1, 'Anne', 2],
    [2, '2026-12-20', 2],
    '4',
    '1',
    [0, 'None', 1],
    [1, 'None', 1],
    [2, 'None', 1],
    '3',
  ])
  expect(new Set(nested.rows.map((r) => r.id)).size).toBe(nested.rows.length)
})

it('cancels a directory request and preserves matching member ids', async () => {
  vi.useFakeTimers()
  try {
    const controller = new AbortController()
    const people = context.people.map((p) => ({
      ...p,
      kind: 'person' as const,
    }))
    const pending = requestPeople(people, 'a', controller.signal)
    controller.abort()
    expect(vi.getTimerCount()).toBe(0)
    await expect(pending).resolves.toEqual([])
    const matches = requestPeople(people, 'EN', new AbortController().signal)
    vi.advanceTimersByTime(400)
    await expect(matches).resolves.toEqual([
      { id: 'leo', label: 'Ben', kind: 'person' },
    ])
  } finally {
    vi.useRealTimers()
  }
})

it('groups equal dates and sets regardless of storage order', () => {
  const duplicate = {
    ...sample,
    id: '4',
    labels: ['b', 'a'],
    due: { day: 20, month: 12, year: 2026 },
  }
  const result = orderRows(
    [sample, duplicate],
    { sort: [], group: ['labels', 'due'] },
    context,
  )
  expect(
    result.rows.map((row) =>
      row.kind === 'group' ? [row.label, row.count] : row.id,
    ),
  ).toEqual([['Beta, Alpha', 2], ['2026-12-20', 2], '1', '4'])
})

it('serves exact independent board windows in field order with empty statuses', () => {
  const source = [sample, other, { ...sample, id: '4', estimate: '3' }]
  const query = {
    text: '',
    group: [],
    sort: [{ fieldId: 'estimate', direction: 'ascending' }],
    filter: { match: 'all', items: [] },
  } as const
  const result = boardResult(source, query, context)
  expect(result.columns).toEqual([
    { id: 'done', title: 'Done', blank: false, count: 1 },
    { id: 'active', title: 'Active', blank: false, count: 2 },
  ])
  const active = { columnId: 'active' }
  const done = { columnId: 'done' }
  expect(result.read(active, 1, 2)).toEqual([sample])
  expect(result.read(done, 0, 1)).toEqual([other])
  expect(result.read(active, 0, 0)).toEqual([])
  const windows = new Map([
    [
      boardListKey(active),
      {
        list: active,
        cards: new Map(result.read(active, 1, 2).map((row) => [1, row])),
      },
    ],
    [
      boardListKey(done),
      {
        list: done,
        cards: new Map(result.read(done, 0, 1).map((row) => [0, row])),
      },
    ],
  ])
  expect(locateCard(windows, '4')).toBeUndefined()
  expect(locateCard(windows, '1')).toEqual({ columnId: 'active', index: 1 })
  expect(locateCard(windows, '2')).toEqual({ columnId: 'done', index: 0 })
  windows.delete(boardListKey(active))
  expect(locateCard(windows, '1')).toBeUndefined()
  expect(
    boardResult(source, { ...query, text: 'release' }, context).columns.map(
      (c) => c.count,
    ),
  ).toEqual([0, 2])
  const owners = boardResult(
    source,
    { ...query, group: ['owner', 'status'] },
    context,
  )
  expect(owners.columns.map((c) => [c.title, c.count])).toEqual([
    ['Anne', 2],
    ['Ben', 1],
  ])
  expect(owners.lanes).toEqual([
    {
      id: 'done',
      title: 'Done',
      blank: false,
      count: 1,
      counts: new Map([['leo', 1]]),
    },
    {
      id: 'active',
      title: 'Active',
      blank: false,
      count: 2,
      counts: new Map([['maya', 2]]),
    },
  ])
  const list = { columnId: 'maya', laneId: 'active' }
  expect(owners.read(list, 0, 1).map((row) => row.id)).toEqual(['4'])
  expect(owners.read({ ...list, laneId: 'done' }, 0, 1)).toEqual([])
})

it('moves across both fields, accepts empty cells and ignores a third group', () => {
  const query = {
    text: '',
    group: ['status', 'owner', 'title'],
    sort: [],
    filter: { match: 'all', items: [] },
  } as const
  const source = [sample, other, { ...sample, id: '4', title: 'Other' }]
  const before = boardResult(source, query, context)
  const to = { columnId: 'done', laneId: 'leo' }
  const next = before.move({
    cardIds: ['1'],
    to,
    place: { kind: 'between', after: '2' },
  })
  if (typeof next === 'string') throw Error(next)
  const after = boardResult(next, query, context)
  expect(after.read(to, 0, 2)).toEqual([
    other,
    { ...sample, status: ['done'], owner: ['leo'] },
  ])
  expect(after.read({ columnId: 'active', laneId: 'maya' }, 0, 2)).toEqual([
    source[2],
  ])
  const located = vi.fn()
  after.locate(new Set(['1']), located)
  expect(located).toHaveBeenCalledWith(to, 1, next[1])
  const empty = { columnId: 'active', laneId: 'leo' }
  const result = before.move({
    cardIds: ['1'],
    to: empty,
    place: { kind: 'start' },
  })
  if (typeof result === 'string') throw Error(result)
  expect(boardResult(result, query, context).read(empty, 0, 1)).toEqual([
    { ...sample, owner: ['leo'] },
  ])
})

it('moves a selection to the front of each lane unless a drop names one', () => {
  const query = {
    text: '',
    group: ['status', 'owner'],
    sort: [],
    filter: { match: 'all', items: [] },
  } as const
  const source = [
    sample,
    other,
    { ...other, id: '4', status: ['active'] },
    { ...sample, id: '5', status: ['done'] },
  ]
  const board = boardResult(source, query, context)
  const move = {
    cardIds: ['1', '4'],
    to: { columnId: 'done' },
    place: { kind: 'start' },
  } as const
  const maya = { ...move.to, laneId: 'maya' }
  const leo = { ...move.to, laneId: 'leo' }
  const menu = board.move(move)
  if (typeof menu === 'string') throw Error(menu)
  const split = boardResult(menu, query, context)
  expect(split.read(maya, 0, 2).map((row) => row.id)).toEqual(['1', '5'])
  expect(split.read(leo, 0, 2).map((row) => row.id)).toEqual(['4', '2'])
  const drop = board.move({ ...move, to: leo })
  if (typeof drop === 'string') throw Error(drop)
  const joined = boardResult(drop, query, context)
  expect(joined.read(leo, 0, 3).map((row) => row.id)).toEqual(['1', '4', '2'])
  expect(joined.read(maya, 0, 2).map((row) => row.id)).toEqual(['5'])
  expect(board.move({ ...move, to: { ...move.to, laneId: 'missing' } })).toBe(
    'changed',
  )
})

it('delivers only the latest requested window in each column', () => {
  vi.useFakeTimers()
  try {
    const requests = boardRequests(true)
    const delivered: string[] = []
    requests.request('active', false, () => delivered.push('first'))
    requests.request('done', false, () => delivered.push('done'))
    vi.advanceTimersByTime(200)
    requests.request('active', false, () => delivered.push('next'))
    vi.advanceTimersByTime(200)
    expect(delivered).toEqual(['done'])
    vi.advanceTimersByTime(200)
    expect(delivered).toEqual(['done', 'next'])
    requests.request('active', false, () => delivered.push('late'))
    requests.request('active', true, () => delivered.push('empty'))
    expect(delivered).toEqual(['done', 'next', 'empty'])
    requests.request('done', false, () => delivered.push('late'))
    requests.clear()
    expect(vi.getTimerCount()).toBe(0)
  } finally {
    vi.useRealTimers()
  }
})

it('returns ordered board ids for a half-open interval and cancels pending reads', async () => {
  vi.useFakeTimers()
  try {
    const result = boardResult(
      [
        sample,
        other,
        { ...sample, id: '4', key: 'WEB-4' },
        { ...sample, id: '5', key: 'WEB-5' },
      ],
      {
        text: '',
        group: [],
        sort: [{ fieldId: 'key', direction: 'descending' }],
        filter: { match: 'all', items: [] },
      },
      context,
    )
    const controller = new AbortController()
    const list = { columnId: 'active' }
    const pending = result.cardIds(list, 0, 3, controller.signal)
    controller.abort()
    expect(vi.getTimerCount()).toBe(0)
    await expect(pending).resolves.toEqual([])
    const ids = result.cardIds(list, 1, 3, new AbortController().signal)
    vi.advanceTimersByTime(400)
    await expect(ids).resolves.toEqual(['4', '1'])
  } finally {
    vi.useRealTimers()
  }
})
