import { expect, it, vi } from 'vitest'
import type {
  FilterCondition,
  FilterPeriod,
} from '../../packages/view-query/src/model'
import {
  evaluate,
  requestRows,
  type WorkItem,
} from '../../apps/storybook/src/view-query-server'

const today = { year: 2026, month: 12, day: 20 }
const context = { today, weekStartsOn: 1, me: 'maya' } as const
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
    expect(receive).toHaveBeenCalledExactlyOnceWith([other])
  } finally {
    vi.useRealTimers()
  }
})
