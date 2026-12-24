import { expect, test } from 'vitest'
import type {
  FilterCondition,
  ViewQuery,
} from '../../packages/view-query/src/model'
import type {
  RecordRow,
  RecordType,
} from '../../domains/work-items/src/record/api'
import {
  describeRow,
  describeType,
} from '../../domains/work-items/src/record/definition'
import {
  canFilter,
  sortKey,
  toQuestion,
} from '../../domains/work-items/src/records/question'
import { windowsAround } from '../../packages/platform/src/windows'
import { record, recordForm } from '../browser/records'

const names = { owner: 'Assignee', schedule: 'Schedule', estimate: 'Estimate' }
const type = {
  id: 'story',
  name: 'Story',
  isTask: false,
  overallSchedule: { dateRangeFieldId: 'plan', estimateFieldId: 'effort' },
  fields: [
    ...recordForm.fields,
    { id: 'plan', key: 'plan', name: 'Plan', kind: 'date_range' },
  ],
  workflow: record.workflow,
} as unknown as RecordType

function query(more: Partial<ViewQuery>): ViewQuery {
  return {
    text: '',
    filter: { match: 'all', items: [] },
    sort: [],
    group: [],
    ...more,
  }
}
function filterOf(...items: FilterCondition[]) {
  return toQuestion('apollo', type, query({ filter: { match: 'all', items } }))
    .filter
}

test('windows cover what is visible and half a window around it', () => {
  expect(windowsAround(0, 20, 100, 1000)).toEqual([0])
  expect(windowsAround(0, 60, 100, 1000)).toEqual([0, 1])
  expect(windowsAround(240, 262, 100, 1000)).toEqual([1, 2, 3])
  expect(windowsAround(260, 270, 100, 1000)).toEqual([2, 3])
  // Behind the last item there is nothing to read, also after the list became shorter.
  expect(windowsAround(0, 60, 100, 60)).toEqual([0])
  expect(windowsAround(240, 262, 100, 300)).toEqual([1, 2])
  expect(windowsAround(940, 960, 100, 101)).toEqual([1])
  expect(windowsAround(0, 0, 100, 0)).toEqual([0])
})

test('a query without conditions asks for everything', () => {
  expect(toQuestion('apollo', type, query({ text: '  ' }))).toEqual({
    projectId: 'apollo',
    typeId: 'story',
    search: '',
    filter: undefined,
    sorts: [],
  })
  expect(
    toQuestion(
      'apollo',
      type,
      query({
        text: ' plan ',
        sort: [
          { fieldId: 'title', direction: 'ascending' },
          { fieldId: 'key', direction: 'descending' },
          { fieldId: 'field/plan.start', direction: 'ascending' },
          // Nothing puts the items in order by it.
          { fieldId: 'field/labels', direction: 'ascending' },
        ],
      }),
    ),
  ).toMatchObject({
    search: 'plan',
    sorts: [
      { property: 'title', direction: 'asc' },
      { property: 'number', direction: 'desc' },
      { fieldId: 'plan', direction: 'asc' },
    ],
  })
  // The server takes no longer text.
  const long = toQuestion('apollo', type, query({ text: 'a'.repeat(300) }))
  expect(long.search).toHaveLength(200)
})

test('an item without a value differs from every value', () => {
  const same = { id: 'c', fieldId: 'field/goal' } as const
  expect(filterOf({ ...same, operator: 'is', text: 'a' })).toEqual({
    fieldId: 'goal',
    operator: 'eq',
    value: 'a',
  })
  expect(filterOf({ ...same, operator: 'isNot', text: 'a' })).toEqual({
    any: [
      { fieldId: 'goal', operator: 'ne', value: 'a' },
      { fieldId: 'goal', operator: 'is_empty' },
    ],
  })
  const urgent = { id: 'c', fieldId: 'field/urgent' } as const
  const on = { kind: 'id', id: 'on' } as const
  expect(filterOf({ ...urgent, operator: 'anyOf', values: [on] })).toEqual({
    fieldId: 'urgent',
    operator: 'eq',
    value: true,
  })
  expect(filterOf({ ...urgent, operator: 'noneOf', values: [on] })).toEqual({
    any: [
      { fieldId: 'urgent', operator: 'eq', value: false },
      { fieldId: 'urgent', operator: 'is_empty' },
    ],
  })
})

test('people, dates and hours go in the words of the server', () => {
  expect(
    filterOf({
      id: 'c',
      fieldId: 'field/reviewers',
      operator: 'anyOf',
      values: [{ kind: 'me' }, { kind: 'id', id: 'liam' }],
    }),
  ).toEqual({
    fieldId: 'reviewers',
    operator: 'any_of',
    value: ['liam'],
    includeCurrentMember: true,
  })
  // The schedule counts in minutes.
  expect(
    filterOf({
      id: 'c',
      fieldId: 'field/effort',
      operator: 'gte',
      number: '1.5',
    }),
  ).toEqual({ fieldId: 'effort', operator: 'gte', value: 90 })
  const due = { id: 'c', fieldId: 'field/due' } as const
  const day = { kind: 'today' } as const
  const today = { unit: 'day', from: 0, to: 0 }
  expect(filterOf({ ...due, operator: 'on', day })).toEqual({
    fieldId: 'due',
    operator: 'within',
    relativeDate: today,
  })
  expect(filterOf({ ...due, operator: 'before', day })).toEqual({
    fieldId: 'due',
    operator: 'lt',
    relativeDate: today,
  })
  expect(
    filterOf({
      ...due,
      operator: 'within',
      period: { kind: 'last', days: 7 },
    }),
  ).toEqual({
    fieldId: 'due',
    operator: 'within',
    relativeDate: { unit: 'day', from: -6, to: 0 },
  })
  expect(
    filterOf({
      ...due,
      operator: 'within',
      period: { kind: 'calendar', unit: 'week', offset: 1 },
    }),
  ).toMatchObject({ relativeDate: { unit: 'week', from: 1, to: 1 } })
})

test('groups of conditions stay together, and a lost field drops out', () => {
  const goal = {
    id: 'a',
    fieldId: 'field/goal',
    operator: 'notEmpty',
  } as const
  const gone = { id: 'b', fieldId: 'field/gone', operator: 'empty' } as const
  const link = { id: 'd', fieldId: 'field/link', operator: 'empty' } as const
  const ask = (items: ViewQuery['filter']['items']) =>
    toQuestion('apollo', type, query({ filter: { match: 'any', items } }))
      .filter
  expect(ask([gone])).toBeUndefined()
  expect(ask([goal, gone])).toEqual({ fieldId: 'goal', operator: 'is_set' })
  expect(
    ask([{ id: 'g', match: 'all', conditions: [goal, link] }, goal]),
  ).toEqual({
    any: [
      {
        all: [
          { fieldId: 'goal', operator: 'is_set' },
          { fieldId: 'link', operator: 'is_empty' },
        ],
      },
      { fieldId: 'goal', operator: 'is_set' },
    ],
  })
})

test('a list offers what the server can do', () => {
  expect(canFilter(type, 'field/due')).toBe(true)
  expect(canFilter(type, 'field/score')).toBe(false)
  expect(canFilter(type, 'title')).toBe(false)
  expect(sortKey(type, 'field/score')).toBeUndefined()
  expect(sortKey(type, 'field/reviewers')).toBeUndefined()
  expect(sortKey(type, 'field/area')).toEqual({ fieldId: 'area' })
})

test('a type gives the columns, and a row its values', () => {
  const { fields, statuses, roles } = describeType(type, names, false)
  expect(statuses.map(({ label, done }) => [label, done])).toEqual([
    ['Open', false],
    ['In progress', false],
    ['Closed', true],
  ])
  expect(roles).toMatchObject({
    schedule: 'field/plan',
    estimate: 'field/effort',
  })
  expect(fields.find(({ id }) => id === 'field/score')?.readOnly).toBe(true)
  expect(fields.find(({ id }) => id === 'field/effort')).toMatchObject({
    type: { kind: 'number', unit: 'hours' },
    readOnly: false,
  })
  const row: RecordRow = {
    id: record.id,
    typeId: 'story',
    title: 'One',
    status: 'open',
    values: {
      effort: 90,
      plan: { startDate: '2027-03-01', endDate: '2027-03-05' },
    },
    assigneeIds: [],
    revision: record.revision,
    canEdit: false,
  }
  expect(describeRow(row, type)).toEqual({
    id: record.id,
    key: '',
    title: 'One',
    status: 'open',
    readOnly: true,
    values: new Map<string, unknown>([
      ['field/effort', { kind: 'text', text: '1.5' }],
      [
        'field/plan',
        {
          kind: 'dates',
          start: { year: 2027, month: 3, day: 1 },
          end: { year: 2027, month: 3, day: 5 },
        },
      ],
    ]),
  })
})
