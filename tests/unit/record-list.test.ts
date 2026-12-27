import { expect, test } from 'vitest'
import { checkValue } from '../../packages/grid/src/write'
import { kindOf } from '../../domains/work-items/src/fields'
import { peopleOf } from '../../domains/work-items/src/record/members'
import type {
  FilterCondition,
  ViewQuery,
} from '../../packages/view-query/src/model'
import type {
  RecordCondition,
  RecordRow,
  RecordType,
} from '../../domains/work-items/src/record/api'
import {
  describeRow,
  describeType,
  rowStatus,
  toRecordChange,
} from '../../domains/work-items/src/record/definition'
import { task } from '../../domains/work-items/src/record/names'
import {
  canFilter,
  forDays,
  sortKey,
  toQuestion,
} from '../../domains/work-items/src/records/question'
import { windowsAround } from '../../packages/platform/src/windows'
import {
  canMove,
  denied,
  unfinished,
  writable,
} from '../../domains/work-items/src/records/rights'
import { record, recordForm } from '../browser/records'

const names = { owner: 'Assignee', schedule: 'Schedule', estimate: 'Estimate' }
const basicRow: RecordRow = {
  id: record.id,
  typeId: 'story',
  title: 'One',
  status: 'open',
  statusName: 'In review',
  statusCategory: 'in_progress',
  statusColor: 'teal',
  createdAt: '2026-12-01T09:30:00Z',
  values: {},
  assigneeIds: [],
  revision: record.revision,
  canEdit: false,
  actions: { update: false, batchUpdate: false, transition: false },
  writableFieldIds: [],
  batchAllowed: false,
  targets: [],
}
const taskType: RecordType = {
  id: 'task',
  name: 'Task',
  isTask: true,
  fields: [],
}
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
    sorts: [{ property: 'manual', direction: 'asc' }],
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
  expect(canFilter(type, 'field/score')).toBe(true)
  expect(canFilter(type, 'title')).toBe(true)
  expect(canFilter(type, 'field/plan.start')).toBe(true)
  expect(canFilter(type, 'field/plan.end')).toBe(true)
  expect(canFilter(type, 'field/gone')).toBe(false)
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
    ...basicRow,
    values: {
      effort: 90,
      plan: { startDate: '2027-03-01', endDate: '2027-03-05' },
    },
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

test('built-in properties, range ends and task estimates use the corresponding selectors', () => {
  expect(
    filterOf(
      { id: '1', fieldId: 'title', operator: 'contains', text: 'file' },
      {
        id: '2',
        fieldId: 'status',
        operator: 'anyOf',
        values: [{ kind: 'id', id: 'retired' }],
      },
      { id: '3', fieldId: 'field/plan.start', operator: 'empty' },
      {
        id: '4',
        fieldId: 'field/plan.end',
        operator: 'after',
        day: { kind: 'today' },
      },
    ),
  ).toEqual({
    all: [
      { property: 'title', operator: 'contains', value: 'file' },
      { property: 'status', operator: 'any_of', value: ['retired'] },
      { fieldId: 'plan', part: 'start', operator: 'is_empty' },
      {
        fieldId: 'plan',
        part: 'end',
        operator: 'gt',
        relativeDate: { unit: 'day', from: 0, to: 0 },
      },
    ],
  })
  const ask = toQuestion(
    'apollo',
    taskType,
    query({
      filter: {
        match: 'any',
        items: [
          {
            id: '1',
            fieldId: task.owner,
            operator: 'anyOf',
            values: [{ kind: 'me' }],
          },
          { id: '2', fieldId: task.estimate, operator: 'lt', number: '1.25' },
          { id: '3', fieldId: task.schedule + '.start', operator: 'notEmpty' },
          {
            id: '4',
            fieldId: task.schedule + '.end',
            operator: 'within',
            period: { kind: 'next', days: 5 },
          },
        ],
      },
      sort: [
        { fieldId: task.schedule + '.end', direction: 'descending' },
        { fieldId: task.schedule + '.start', direction: 'ascending' },
      ],
    }),
  )
  expect(ask.filter).toStrictEqual({
    any: [
      { property: 'assignee', operator: 'any_of', includeCurrentMember: true },
      { property: 'estimate_minutes', operator: 'lt', value: 75 },
      { property: 'start_date', operator: 'is_set' },
      {
        property: 'due_date',
        operator: 'within',
        relativeDate: { unit: 'day', from: 0, to: 4 },
      },
    ],
  })
  expect(ask.sorts).toEqual([
    { property: 'due_date', direction: 'desc' },
    { property: 'start_date', direction: 'asc' },
  ])
  expect(sortKey(taskType, task.owner)).toBeUndefined()
  expect(sortKey(taskType, task.estimate)).toBeUndefined()
})

test('the item names its own status even when its workflow has been replaced', () => {
  expect(rowStatus(basicRow)).toEqual({
    id: 'open',
    label: 'In review',
    hue: 'teal',
    done: false,
  })
  expect(
    rowStatus({ ...basicRow, statusColor: 'brown', statusCategory: 'done' }),
  ).toMatchObject({ hue: 'brown', done: true })
  const field = describeType(type, names, false).fields.find(
    ({ id }) => id === 'field/area',
  )
  expect(field?.type).toMatchObject({
    options: [
      { id: 'web', hue: 'purple' },
      { id: 'app', hue: 'teal' },
    ],
  })
})

test('a filter can name a parent while edits can only add enabled leaves', () => {
  const options = [
    { id: 'web', label: 'Web', parentId: 'platform', color: 'blue' },
    { id: 'platform', label: 'Platform', color: 'purple' },
    { id: 'desktop', label: 'Desktop', parentId: 'old' },
    { id: 'old', label: 'Old', disabled: true },
    { id: 'mac', label: 'Mac', parentId: 'desktop', color: 'teal' },
    { id: 'beta', label: 'Beta', disabled: true },
  ]
  const grouped: RecordType = {
    ...type,
    fields: [{ id: 'area', name: 'Area', kind: 'multi_select', options }],
  }
  const [area] = describeType(grouped, names, false).fields
  if (!area) throw Error('AREA_MISSING')
  const kind = kindOf(area.type)
  const reading = {
    t: () => '',
    people: peopleOf([], 'me'),
    personOf: () => undefined,
    dates: { month: () => '', date: () => '', range: () => '' },
  }
  const edit = kind.column?.edit?.(area, reading)
  if (edit?.kind !== 'options') throw Error('OPTIONS_MISSING')
  for (const id of ['platform', 'old', 'desktop', 'mac', 'beta'])
    expect(checkValue(edit, [id], []), id).toBeUndefined()
  const row = describeRow({ ...basicRow, values: { area: ['mac'] } }, grouped)
  expect(kind.display(row.values.get(area.id), reading)).toMatchObject({
    options: [{ id: 'mac', label: 'Mac', hue: 'teal' }],
  })
  expect(checkValue(edit, ['mac', 'web'], ['mac'])?.change).toEqual({
    kind: 'options-multiple',
    previous: ['mac'],
    value: ['mac', 'web'],
  })
  const [filter] = kind.queries(area, reading)
  if (filter?.type.kind !== 'options') throw Error('FILTER_MISSING')
  expect(filter.type.options.find(({ id }) => id === 'platform')).toEqual({
    kind: 'option',
    id: 'platform',
    label: 'Platform',
    hue: 'purple',
  })
  const condition = {
    id: 'one',
    fieldId: area.id,
    operator: 'anyOf',
    values: [{ kind: 'id', id: 'platform' }],
  } as const
  const ask = query({ filter: { match: 'all', items: [condition] } })
  expect(toQuestion('apollo', grouped, ask).filter).toEqual({
    fieldId: 'area',
    operator: 'any_of',
    value: ['platform'],
  })
})

test('an option must reach a root within the five levels of the field', () => {
  const options = [
    { id: 'a', label: 'A' },
    { id: 'b', label: 'B', parentId: 'a' },
    { id: 'c', label: 'C', parentId: 'b' },
    { id: 'd', label: 'D', parentId: 'c' },
    { id: 'leaf', label: 'Leaf', parentId: 'd' },
    { id: 'e', label: 'E', parentId: 'd' },
    { id: 'too-deep', label: 'Too deep', parentId: 'e' },
    { id: 'missing', label: 'Missing', parentId: 'gone' },
    { id: 'loop', label: 'Loop', parentId: 'loop' },
    { id: 'cycle', label: 'Cycle', parentId: 'loop' },
  ]
  const grouped: RecordType = {
    ...type,
    fields: [{ id: 'area', name: 'Area', kind: 'select', options }],
  }
  const [area] = describeType(grouped, names, false).fields
  if (area?.type.kind !== 'options') throw Error('OPTIONS_MISSING')
  expect(area.type.options.filter(({ disabled }) => disabled !== true)).toEqual(
    [{ id: 'leaf', label: 'Leaf', hue: 'gray' }],
  )
})

test('a task reads both dates and hours and replaces the full schedule on every edit', () => {
  const { fields, roles } = describeType(taskType, names, false)
  expect(roles).toEqual(task)
  expect(fields.map(({ id }) => id)).toEqual([
    task.owner,
    task.schedule,
    task.estimate,
  ])
  const row = {
    ...basicRow,
    typeId: taskType.id,
    actions: { ...basicRow.actions, update: true },
    schedule: {
      startDate: '2027-03-01',
      dueDate: '2027-03-02',
      estimateMinutes: 90,
    },
  }
  const item = describeRow(row, taskType)
  expect(item.values.get(task.estimate)).toEqual({ kind: 'text', text: '1.5' })
  expect(item.values.get(task.schedule)).toEqual({
    kind: 'dates',
    start: { year: 2027, month: 3, day: 1 },
    end: { year: 2027, month: 3, day: 2 },
  })
  const detail = { record: row, fields: taskType.fields }
  expect(
    toRecordChange(detail, taskType, {
      values: new Map([[task.estimate, { kind: 'text', text: '2.25' }]]),
    }),
  ).toStrictEqual({ schedule: { ...row.schedule, estimateMinutes: 135 } })
  expect(
    toRecordChange(detail, taskType, {
      values: new Map([[task.schedule, undefined]]),
    }),
  ).toStrictEqual({ schedule: { estimateMinutes: 90 } })
})

test('only the rights and targets of this item admit a write', () => {
  const edit = {
    ...basicRow,
    canEdit: true,
    actions: { ...basicRow.actions, update: true },
    writableFieldIds: ['effort'],
  }
  expect(writable({ ...basicRow, canEdit: true }, 'title')).toBe(false)
  expect(writable(edit, 'title')).toBe(true)
  expect(writable(edit, 'field/goal')).toBe(false)
  expect(writable(edit, 'field/effort')).toBe(true)
  expect(
    denied(edit, { values: new Map([['field/goal', undefined]]) }, false),
  ).toBe('forbidden')
  expect(denied(edit, { title: 'Batch' }, true)).toBe('forbidden')
  const move = {
    ...basicRow,
    actions: { ...basicRow.actions, transition: true, batchUpdate: true },
    targets: [
      { status: 'ready', allowed: true },
      { status: 'doing', allowed: false },
      { status: 'form', allowed: true, requiresForm: true },
      { status: 'stop', allowed: true, willArchive: true },
    ],
  }
  expect(canMove(move, 'ready', false)).toBe(true)
  expect(denied(move, { title: 'Changed', status: 'ready' }, false)).toBe(
    'forbidden',
  )
  expect(canMove(move, 'ready', true)).toBe(false)
  expect(canMove({ ...move, batchAllowed: true }, 'ready', true)).toBe(true)
  for (const status of ['doing', 'form', 'stop', 'missing'])
    expect(denied(move, { status }, false)).toBe('step')
  const pause = { at: basicRow.createdAt }
  for (const stop of [{ freeze: pause }, { termination: pause }]) {
    expect(writable({ ...edit, ...stop }, task.schedule)).toBe(false)
    expect(canMove({ ...move, ...stop }, 'ready', false)).toBe(false)
  }
  expect(
    describeRow({ ...edit, freeze: pause, termination: pause }, type),
  ).toMatchObject({
    status: edit.status,
    frozen: true,
    terminated: true,
    readOnly: true,
  })
})

test('mark done skips a completed row even when its pinned status is no longer published', () => {
  const closed = {
    ...basicRow,
    id: 'other',
    status: 'retired',
    statusCategory: 'done' as const,
  }
  expect(unfinished([closed, basicRow])).toEqual([basicRow])
  expect(unfinished([closed])).toEqual([])
})

test('the calendar asks for either endpoint or an item spanning the whole visible period', () => {
  const range = {
    first: { year: 2027, month: 3, day: 1 },
    last: { year: 2027, month: 3, day: 7 },
  }
  const question = toQuestion('apollo', taskType, query({ text: 'plan' }))
  const within = {
    operator: 'within',
    value: { startDate: '2027-03-01', endDate: '2027-03-07' },
  }
  expect(forDays(question, taskType, range)).toEqual({
    ...question,
    filter: {
      any: [
        { property: 'start_date', ...within },
        { property: 'due_date', ...within },
        {
          all: [
            { property: 'start_date', operator: 'lte', value: '2027-03-07' },
            { property: 'due_date', operator: 'gte', value: '2027-03-01' },
          ],
        },
      ],
    },
  })
  const filter = filterOf({
    id: 'a',
    fieldId: 'title',
    operator: 'is',
    text: 'one',
  })
  expect(forDays({ ...question, filter }, type, range)?.filter).toEqual({
    all: [filter, { fieldId: 'plan', ...within }],
  })
})

test('a grouped negative comparison and the calendar stay within four filter levels', () => {
  const nested = {
    any: [
      { property: 'title', operator: 'ne', value: 'A' } as const,
      { property: 'title', operator: 'is_empty' } as const,
    ],
  }
  const open = {
    property: 'status',
    operator: 'any_of',
    value: ['open'],
  } satisfies RecordCondition
  const urgent = {
    property: 'title',
    operator: 'contains',
    value: 'urgent',
  } as const
  const question = {
    ...toQuestion('apollo', taskType, query({})),
    filter: { any: [{ all: [nested, open] }, urgent] },
  }
  const range = {
    first: { year: 2027, month: 3, day: 1 },
    last: { year: 2027, month: 3, day: 7 },
  }
  const value = { startDate: '2027-03-01', endDate: '2027-03-07' }
  const overlap = [
    {
      any: [
        { property: 'start_date', operator: 'lte', value: value.endDate },
        { property: 'due_date', operator: 'within', value },
      ],
    },
    {
      any: [
        { property: 'due_date', operator: 'gte', value: value.startDate },
        { property: 'start_date', operator: 'within', value },
      ],
    },
  ]
  expect(forDays(question, taskType, range)?.filter).toEqual({
    any: [{ all: [nested, open, ...overlap] }, { all: [urgent, ...overlap] }],
  })
})
