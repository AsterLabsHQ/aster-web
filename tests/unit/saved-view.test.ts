import { expect, test } from 'vitest'
import type {
  RecordFilter,
  RecordType,
} from '../../domains/work-items/src/record/api'
import { task } from '../../domains/work-items/src/record/definition'
import {
  canFilter,
  forDays,
  groupBy,
  sortKey,
} from '../../domains/work-items/src/records/question'
import {
  canCopyView,
  canSaveScale,
  canEditQuickFilters,
  canSaveView,
  changedView,
  editView,
  isSorted,
  newView,
  openView,
  quickFilter,
  viewQuestion,
  type ViewState,
} from '../../domains/work-items/src/records/view'
import type { SavedView } from '../../domains/work-items/src/records/view-types'
import type {
  FilterCondition,
  ViewFilter,
  ViewQuery,
} from '../../packages/view-query/src/model'

const type: RecordType = {
  id: 'story',
  name: 'Story',
  isTask: false,
  overallSchedule: { dateRangeFieldId: 'plan', estimateFieldId: 'estimate' },
  fields: [
    { id: 'line', name: 'Text', kind: 'text' },
    { id: 'detail', name: 'Description', kind: 'rich_text' },
    { id: 'address', name: 'Link', kind: 'url' },
    { id: 'weight', name: 'Weight', kind: 'number' },
    { id: 'estimate', name: 'Estimate', kind: 'number' },
    { id: 'progress', name: 'Progress', kind: 'percentage' },
    { id: 'flag', name: 'Flag', kind: 'boolean' },
    { id: 'owner', name: 'Owner', kind: 'member' },
    { id: 'team', name: 'Team', kind: 'multi_member' },
    { id: 'priority', name: 'Priority', kind: 'select' },
    { id: 'color', name: 'Color', kind: 'multi_select' },
    { id: 'day', name: 'Day', kind: 'date' },
    { id: 'due', name: 'Due', kind: 'date' },
    { id: 'plan', name: 'Plan', kind: 'date_range' },
    { id: 'files', name: 'Files', kind: 'attachment' },
    { id: 'group', name: 'Group', kind: 'compound' },
    { id: 'topics', name: 'Topics', kind: 'tags' },
    ...(['number', 'text', 'boolean', 'date'] as const).map((resultKind) => ({
      id: resultKind,
      name: resultKind,
      kind: 'formula' as const,
      formula: { resultKind },
    })),
  ],
}
const taskType: RecordType = {
  id: 'task',
  name: 'Task',
  isTask: true,
  fields: [],
}
const base: SavedView = {
  id: 'in-progress',
  name: 'In progress',
  typeId: type.id,
  visibility: 'private',
  mode: 'list',
  descending: false,
  revision: 'b'.repeat(64),
  canEdit: true,
  canDelete: true,
  canManageAccess: false,
  canQuery: true,
  canReplaceCriteria: true,
}

function filtered(filter: ViewFilter, selected = type): ViewState {
  const all = openView(selected)
  return { ...all, query: { ...all.query, filter } }
}

function savedDraft(draft: ViewState, selected = type) {
  const request = newView(selected, undefined, draft, '  Test  ', 'private')
  if (!request) throw Error('VIEW_REFUSED')
  return { ...base, ...request }
}

const id = 'saved'
const me = { kind: 'me' } as const
const person = { kind: 'id', id: 'lee' } as const
const option = { kind: 'id', id: 'old' } as const
const on = { kind: 'id', id: 'on' } as const
const off = { kind: 'id', id: 'off' } as const
const first = { year: 2026, month: 5, day: 2 }
const last = { year: 2026, month: 5, day: 9 }
const today = { kind: 'today' } as const
const exact = { kind: 'date', date: last } as const

function roundTrip(row: FilterCondition, selected = type) {
  const draft = filtered({ match: 'all', items: [row] }, selected)
  const saved = savedDraft(draft, selected)
  const restored = openView(selected, saved)
  expect(restored.foreign).toBe(false)
  expect(restored.query).toEqual(draft.query)
  expect(quickFilter(selected, restored)).toEqual(saved.filter)
  expect(changedView(selected, saved, draft)).toBe(false)
}

test('text and numeric operators return with their field kind, hours and decimal places', () => {
  for (const fieldId of [
    'title',
    'field/line',
    'field/detail',
    'field/address',
    'field/text',
  ]) {
    for (const operator of ['contains', 'notContains', 'is', 'isNot'] as const)
      roundTrip({ id, fieldId, operator, text: 'Quarterly notes' })
    roundTrip({ id, fieldId, operator: 'empty' })
    roundTrip({ id, fieldId, operator: 'notEmpty' })
  }
  for (const operator of ['eq', 'ne', 'lt', 'lte', 'gt', 'gte'] as const) {
    for (const fieldId of [
      'key',
      'field/weight',
      'field/progress',
      'field/number',
    ])
      roundTrip({ id, fieldId, operator, number: '0.00000001' })
    roundTrip({ id, fieldId: 'field/estimate', operator, number: '1.25' })
    roundTrip(
      { id, fieldId: task.estimate, operator, number: '1.25' },
      taskType,
    )
  }
})

test('options, people, Me and both states of a flag round trip', () => {
  for (const operator of ['anyOf', 'noneOf'] as const) {
    for (const fieldId of ['field/flag', 'field/boolean']) {
      roundTrip({ id, fieldId, operator, values: [on] })
      roundTrip({ id, fieldId, operator, values: [off] })
    }
    for (const fieldId of ['status', 'field/priority', 'field/color'])
      roundTrip({ id, fieldId, operator, values: [option] })
    for (const fieldId of ['field/owner', 'field/team'])
      roundTrip({ id, fieldId, operator, values: [me, person] })
  }
  roundTrip({ id, fieldId: 'field/flag', operator: 'anyOf', values: [on, off] })
  roundTrip({ id, fieldId: 'field/color', operator: 'allOf', values: [option] })
  roundTrip({
    id,
    fieldId: 'field/team',
    operator: 'allOf',
    values: [me, person],
  })
  roundTrip(
    { id, fieldId: task.owner, operator: 'allOf', values: [me] },
    taskType,
  )
})

test('dates, periods, both ends of a range and task dates stay relative or exact', () => {
  for (const fieldId of [
    'field/day',
    'field/date',
    'field/plan.start',
    'field/plan.end',
  ]) {
    for (const operator of ['on', 'before', 'after'] as const) {
      roundTrip({ id, fieldId, operator, day: today })
      roundTrip({ id, fieldId, operator, day: exact })
    }
    roundTrip({ id, fieldId, operator: 'between', start: first, end: last })
    for (const unit of ['week', 'month'] as const)
      for (const offset of [-1, 0, 1] as const)
        roundTrip({
          id,
          fieldId,
          operator: 'within',
          period: { kind: 'calendar', unit, offset },
        })
    for (const kind of ['last', 'next'] as const)
      roundTrip({
        id,
        fieldId,
        operator: 'within',
        period: { kind, days: 999 },
      })
  }
  for (const end of ['.start', '.end'])
    roundTrip(
      { id, fieldId: task.schedule + end, operator: 'before', day: exact },
      taskType,
    )
})

const urgent: FilterCondition = {
  id: 'urgent',
  fieldId: 'title',
  operator: 'contains',
  text: 'urgent',
}
const titleFilter = {
  property: 'title',
  operator: 'contains',
  value: urgent.text,
} satisfies RecordFilter
const open = {
  property: 'status',
  operator: 'any_of',
  value: ['open'],
} satisfies RecordFilter
const mine = {
  fieldId: 'owner',
  operator: 'any_of',
  includeCurrentMember: true,
} satisfies RecordFilter
const quickFilters = [
  { id: 'mine', name: 'Mine', filter: mine },
  { id: 'urgent', name: 'Urgent', filter: titleFilter },
]

test('a flattened OR and a four-level grouped negative comparison reopen as editable conditions', () => {
  const negative: FilterCondition = {
    id,
    fieldId: 'title',
    operator: 'isNot',
    text: 'skip',
  }
  const draft = filtered({
    match: 'any',
    items: [
      negative,
      { id: 'g', match: 'all', conditions: [negative, urgent] },
    ],
  })
  const saved = savedDraft(draft)
  const read = openView(type, saved)
  expect(read.query.filter).toMatchObject({
    match: 'any',
    items: [
      { operator: 'isNot', text: 'skip' },
      {
        match: 'all',
        conditions: [{ operator: 'isNot' }, { operator: 'contains' }],
      },
    ],
  })
  expect(quickFilter(type, read)).toEqual(saved.filter)
  expect(changedView(type, saved, draft)).toBe(false)
  const preview = viewQuestion(
    'apollo',
    type,
    { ...base, quickFilters },
    { ...draft, quickFilters },
    ['mine'],
  )
  const notSkipped = [
    { property: 'title', operator: 'ne', value: 'skip' },
    { property: 'title', operator: 'is_empty' },
  ]
  expect(preview.filter).toEqual({
    any: [
      ...notSkipped.map((part) => ({ all: [part, mine] })),
      { all: [{ any: notSkipped }, titleFilter, mine] },
    ],
  })
})

test('a named state stores the layout, calendar and each sort key', () => {
  const query: ViewQuery = {
    ...openView(type).query,
    text: 'priority',
    sort: [
      { fieldId: 'key', direction: 'descending' },
      { fieldId: 'status', direction: 'ascending' },
      { fieldId: 'field/plan.start', direction: 'ascending' },
    ],
  }
  const calendar = { startFieldId: 'day', endFieldId: 'due' }
  for (const look of ['table', 'gantt', 'calendar'] as const) {
    const draft = { ...openView(type), query, look, calendar }
    const saved = savedDraft(draft)
    expect(saved).toMatchObject({
      name: 'Test',
      search: 'priority',
      mode: 'list',
      typeId: type.id,
      fieldSorts: [
        { property: 'number', direction: 'desc' },
        { property: 'status', direction: 'asc' },
        { fieldId: 'plan', direction: 'asc' },
      ],
      schedule: { layout: look, calendar },
    })
    expect(openView(type, saved)).toEqual(draft)
  }
  const saved = savedDraft({ ...openView(type), query })
  const changed = { ...openView(type, saved), look: 'gantt' as const }
  expect(changedView(type, saved, changed)).toBe(true)
  expect(editView(type, saved, changed, saved.name)).toMatchObject({
    schedule: { layout: 'gantt' },
    revision: saved.revision,
  })
})

test('saved criteria execute once by ID, but edits replace them and intersect selected quick filters', () => {
  const saved: SavedView = {
    ...base,
    search: 'engineering',
    filter: open,
    fieldSorts: [{ property: 'number', direction: 'asc' }],
    quickFilters,
  }
  const read = openView(type, saved)
  function ask(draft: ViewState) {
    return viewQuestion('apollo', type, saved, draft, ['mine', 'urgent'])
  }
  expect(ask(read)).toEqual({
    projectId: 'apollo',
    typeId: type.id,
    search: '',
    sorts: [],
    viewId: saved.id,
    quickFilterIds: ['mine', 'urgent'],
    filter: undefined,
  })
  const clear = { ...read, query: { ...read.query, sort: [] } }
  expect(ask(clear)).toEqual({
    projectId: 'apollo',
    typeId: type.id,
    viewId: saved.id,
    quickFilterIds: ['mine', 'urgent'],
    search: '',
    filter: undefined,
    sorts: [{ property: 'manual', direction: 'asc' }],
  })
  expect(isSorted(type, saved, read)).toBe(true)
  expect(isSorted(type, saved, clear)).toBe(false)
  const draft = {
    ...read,
    query: {
      ...read.query,
      text: '',
      filter: { ...read.query.filter, items: [] },
    },
  }
  expect(ask(draft)).toEqual({
    projectId: 'apollo',
    typeId: type.id,
    search: '',
    sorts: saved.fieldSorts,
    filter: { all: [mine, titleFilter] },
  })
  expect(editView(type, saved, draft, 'Ready')).toEqual({
    mode: 'list',
    typeId: type.id,
    name: 'Ready',
    visibility: 'private',
    revision: saved.revision,
    replaceCriteria: true,
    quickFilters,
    fieldSorts: saved.fieldSorts,
    descending: false,
  })
  expect(changedView(type, saved, read)).toBe(false)
  expect(changedView(type, saved, draft)).toBe(true)
})

test('new and renamed quick filters preserve the main filter, and unsaved chips preview without an unknown ID', () => {
  const saved = { ...base, filter: open }
  const draft = { ...openView(type, saved), quickFilters }
  expect(viewQuestion('apollo', type, saved, draft, ['mine'])).toMatchObject({
    viewId: saved.id,
    filter: mine,
  })
  expect(editView(type, saved, draft, base.name)).toMatchObject({
    filter: open,
    quickFilters,
  })
  const reader = { ...saved, canEdit: false }
  expect(canEditQuickFilters(reader)).toBe(false)
  expect(editView(type, reader, draft, 'Name')).toBeUndefined()
})

test('foreign groups, properties and operators are one removable unit that survives a copy and a sort edit', () => {
  const cases: RecordFilter[] = [
    { any: [{ all: [mine, { any: [open, titleFilter] }] }, titleFilter] },
    { property: 'title', operator: 'ne', value: 'skip' },
    { property: 'created_at', operator: 'is_set' },
    { property: 'sprint', operator: 'any_of', value: ['active'] },
    {
      fieldId: 'plan',
      operator: 'within',
      value: { startDate: '2026-05-02', endDate: '2026-05-09' },
    },
    { fieldId: 'topics', operator: 'contains', value: 'new' },
    { fieldId: 'files', operator: 'is_set' },
    { fieldId: 'group', operator: 'is_empty' },
    {
      fieldId: 'day',
      operator: 'lte',
      relativeDate: { unit: 'day', from: 0, to: 3 },
    },
  ]
  for (const filter of cases) {
    const saved = { ...base, filter }
    const read = openView(type, saved)
    expect(read.foreign).toBe(true)
    expect(read.query.filter.items).toEqual([])
    expect(newView(type, saved, read, 'Copy', 'shared')?.filter).toEqual(filter)
    const query: ViewQuery = {
      ...read.query,
      sort: [{ fieldId: 'title', direction: 'descending' }],
    }
    expect(editView(type, saved, { ...read, query }, saved.name)).toMatchObject(
      {
        replaceCriteria: true,
        filter,
        fieldSorts: [{ property: 'title', direction: 'desc' }],
      },
    )
    const removed = { ...read, foreign: false }
    expect(editView(type, saved, removed, saved.name)).not.toHaveProperty(
      'filter',
    )
    expect(viewQuestion('apollo', type, saved, removed, [])).not.toHaveProperty(
      'viewId',
    )
  }
})

test('protected settings cannot leak through a copy or be overwritten by a collaborator', () => {
  const saved: SavedView = {
    ...base,
    visibility: 'shared',
    criteriaAudience: 'project_administrators',
    accessMode: 'project',
    canReplaceCriteria: false,
    formulaSort: { fieldId: 'number', direction: 'desc' },
    filter: open,
    search: 'hidden',
    columns: ['weight'],
  }
  const read = openView(type, saved)
  expect(read.foreign).toBe(true)
  expect(canCopyView(saved, read)).toBe(false)
  expect(editView(type, saved, read, 'Renamed')).toEqual({
    mode: 'list',
    typeId: type.id,
    name: 'Renamed',
    visibility: 'shared',
    columns: ['weight'],
    revision: saved.revision,
  })
  const narrowed = {
    ...read,
    query: filtered({ match: 'all', items: [urgent] }).query,
  }
  expect(viewQuestion('apollo', type, saved, narrowed, [])).toMatchObject({
    viewId: saved.id,
    filter: titleFilter,
    fieldIds: type.fields.map(({ id }) => id),
  })
  expect(canSaveView(type, saved, narrowed)).toBe(false)
  expect(newView(type, saved, narrowed, 'Copy', 'private')).toBeUndefined()
  const removed = { ...narrowed, foreign: false }
  expect(viewQuestion('apollo', type, saved, removed, [])).toEqual({
    projectId: 'apollo',
    typeId: type.id,
    search: '',
    filter: titleFilter,
    sorts: [{ property: 'manual', direction: 'asc' }],
  })
  expect(newView(type, saved, removed, 'Copy', 'private')).toEqual({
    mode: 'list',
    typeId: type.id,
    name: 'Copy',
    visibility: 'private',
    filter: titleFilter,
    columns: ['weight'],
    fieldSorts: [{ property: 'manual', direction: 'asc' }],
  })
})

test('fixed views always query their membership and cannot become condition views', () => {
  const saved: SavedView = { ...base, scope: 'fixed', filter: open }
  const draft = filtered({ match: 'all', items: [urgent] })
  expect(openView(type, saved).query.filter.items).toEqual([])
  expect(viewQuestion('apollo', type, saved, draft, [])).toMatchObject({
    viewId: saved.id,
    filter: titleFilter,
  })
  expect(canCopyView(saved, draft)).toBe(false)
  expect(editView(type, saved, draft, 'Rename')).toBeUndefined()
})

test('a saved status and assignee become ordinary conditions, with the formula order preserved across edits', () => {
  const saved: SavedView = {
    ...base,
    typeId: taskType.id,
    statusId: 'open',
    assigneeId: 'lee',
    fieldSorts: [],
    formulaSort: { fieldId: 'score', direction: 'asc' },
  }
  const read = openView(taskType, saved)
  expect(read.query.filter.items).toMatchObject([
    {
      fieldId: 'status',
      operator: 'anyOf',
      values: [{ kind: 'id', id: 'open' }],
    },
    { fieldId: task.owner, operator: 'anyOf', values: [person] },
  ])
  const copy = newView(taskType, saved, read, 'Copy', 'private')
  expect(copy).toMatchObject({
    statusId: 'open',
    assigneeId: 'lee',
    formulaSort: saved.formulaSort,
  })
  expect(copy).not.toHaveProperty('fieldSorts')
  const draft = filtered({ match: 'all', items: [urgent] }, taskType)
  expect(viewQuestion('apollo', taskType, saved, draft, [])).toEqual({
    projectId: 'apollo',
    typeId: taskType.id,
    search: '',
    filter: titleFilter,
    sorts: [],
    formulaSort: saved.formulaSort,
  })
  const updated = editView(taskType, saved, draft, saved.name)
  expect(updated).toMatchObject({
    filter: titleFilter,
    formulaSort: saved.formulaSort,
  })
  expect(updated).not.toHaveProperty('statusId')
  expect(updated).not.toHaveProperty('assigneeId')
})

test('saving a stale view cleans missing fields while preserving other settings and foreign properties', () => {
  const saved: SavedView = {
    ...base,
    stale: true,
    filter: { all: [open, { fieldId: 'removed', operator: 'is_set' }] },
    formulaSort: { fieldId: 'gone', direction: 'desc' },
    groupFieldId: 'priority',
    columns: ['__title', 'removed', 'priority'],
    schedule: {
      layout: 'gantt',
      showTasks: true,
      columns: ['weight', 'gone'],
      calendar: { startFieldId: 'day', endFieldId: 'removed' },
    },
  }
  expect(editView(type, saved, openView(type, saved), 'Saved')).toEqual({
    name: 'Saved',
    visibility: 'private',
    mode: 'list',
    typeId: type.id,
    revision: saved.revision,
    replaceCriteria: true,
    descending: false,
    filter: { all: [open] },
    fieldSorts: [{ property: 'manual', direction: 'asc' }],
    groupFieldId: 'priority',
    columns: ['__title', 'priority'],
    schedule: { layout: 'gantt', showTasks: true, columns: ['weight'] },
  })
})

test('calendar windows use the custom date field or intersection of custom endpoints', () => {
  const question = viewQuestion('apollo', type, base, openView(type, base), [])
  const range = { first, last }
  expect(forDays(question, type, range, { startFieldId: 'day' })).toEqual({
    ...question,
    filter: {
      fieldId: 'day',
      operator: 'within',
      value: { startDate: '2026-05-02', endDate: '2026-05-09' },
    },
  })
  expect(
    forDays(question, type, range, { startFieldId: 'day', endFieldId: 'due' }),
  ).toEqual({
    ...question,
    filter: {
      all: [
        { fieldId: 'day', operator: 'lte', value: '2026-05-09' },
        { fieldId: 'due', operator: 'gte', value: '2026-05-02' },
      ],
    },
  })
})

test('a board saves its select field and project order without list schedule settings', () => {
  const first = openView(type)
  const draft: ViewState = {
    ...first,
    look: 'board',
    query: { ...first.query, group: ['field/priority'] },
  }
  const saved = savedDraft(draft)
  expect(saved).toMatchObject({
    mode: 'board',
    groupBy: { fieldId: 'priority' },
    fieldSorts: [{ property: 'manual', direction: 'asc' }],
  })
  expect(saved).not.toHaveProperty('schedule')
  expect(openView(type, saved)).toEqual(draft)
  expect(isSorted(type, saved, draft)).toBe(false)
  expect(changedView(type, saved, draft)).toBe(false)
  expect(viewQuestion('apollo', type, saved, draft, [])).toMatchObject({
    viewId: saved.id,
    sorts: [],
  })
  const status = { ...draft, query: { ...draft.query, group: ['status'] } }
  expect(changedView(type, saved, status)).toBe(true)
  expect(editView(type, saved, status, 'Workflow')).toStrictEqual({
    mode: 'board',
    name: 'Workflow',
    visibility: 'private',
    typeId: type.id,
    revision: saved.revision,
    replaceCriteria: true,
    descending: false,
    groupBy: { property: 'status' },
    fieldSorts: [{ property: 'manual', direction: 'asc' }],
  })
  const sorted: ViewState = {
    ...draft,
    query: {
      ...draft.query,
      sort: [{ fieldId: 'title', direction: 'ascending' }],
    },
  }
  expect(editView(type, saved, sorted, 'Sorted')).toMatchObject({
    groupBy: { fieldId: 'priority' },
    fieldSorts: [{ property: 'title', direction: 'asc' }],
    replaceCriteria: true,
  })
  expect(isSorted(type, saved, sorted)).toBe(true)
})

test('lists and boards keep every grouping of the toolbar', () => {
  const tasks = { ...type, isTask: true }
  for (const look of ['table', 'gantt', 'board'] as const)
    for (const [field, groupBy] of [
      ['status', { property: 'status' }],
      ['type', { property: 'type' }],
      [task.owner, { property: 'assignee' }],
      ['field/priority', { fieldId: 'priority' }],
      ['field/color', { fieldId: 'color' }],
      ['field/team', { fieldId: 'team' }],
      ['field/topics', { fieldId: 'topics' }],
      ['field/flag', { fieldId: 'flag' }],
    ] as const) {
      const first = openView(tasks)
      const draft = {
        ...first,
        look,
        query: { ...first.query, group: [field] },
      }
      const saved = savedDraft(draft, tasks)
      expect(saved).toMatchObject({ groupBy })
      expect(openView(tasks, saved)).toEqual(draft)
      expect(changedView(tasks, saved, draft)).toBe(false)
      const plain = { ...draft, query: { ...draft.query, group: [] } }
      if (look === 'board' && field === 'status') {
        expect(changedView(tasks, saved, plain)).toBe(false)
        continue
      }
      // The server only forgets a grouping when an edit replaces the view.
      const cleared = editView(tasks, saved, plain, saved.name)
      expect(cleared).toMatchObject({ replaceCriteria: true })
      expect(cleared).not.toHaveProperty('groupBy')
      const reader = { ...saved, canReplaceCriteria: false }
      expect(canSaveView(tasks, reader, plain)).toBe(false)
    }
})

test('a view keeps its scale and its color', () => {
  const first = { ...openView(type), look: 'gantt' as const }
  const draft = {
    ...first,
    display: { scale: 'quarter' as const, color: 'field/priority' },
  }
  const saved = savedDraft(draft)
  expect(saved.schedule).toEqual({
    layout: 'gantt',
    zoom: 'quarter',
    colorBy: { fieldId: 'priority' },
  })
  expect(openView(type, saved)).toEqual(draft)
  const plain = { ...draft, display: { scale: 'week' as const } }
  expect(changedView(type, saved, plain)).toBe(true)
  const cleared = editView(type, saved, plain, saved.name)
  expect(cleared).toMatchObject({ replaceCriteria: true })
  expect(cleared?.schedule).toEqual({ layout: 'gantt', zoom: 'week' })
  // Another scale or color needs no right to replace the criteria.
  const reader = { ...saved, canReplaceCriteria: false }
  expect(canSaveView(type, reader, plain)).toBe(false)
  const status = {
    ...draft,
    display: { scale: 'day' as const, color: 'status' },
  }
  const edit = editView(type, reader, status, saved.name)
  expect(edit).not.toHaveProperty('replaceCriteria')
  expect(edit?.schedule).toEqual({
    layout: 'gantt',
    zoom: 'day',
    colorBy: { property: 'status' },
  })
  // A list without days has no scale. Its first one needs the right to replace.
  const list = savedDraft(openView(type))
  expect(canSaveView(type, { ...list, canReplaceCriteria: false }, draft)).toBe(
    false,
  )
  expect(editView(type, list, draft, 'Plan')).toMatchObject({
    replaceCriteria: true,
  })
})

test('a scale that no view can keep leaves the saved one alone', () => {
  const saved = savedDraft({
    ...openView(type),
    look: 'gantt',
    display: { scale: 'month' },
  })
  const read = openView(type, saved)
  const draft = { ...read, display: { scale: 'half-year' as const } }
  expect(canSaveScale(read)).toBe(true)
  expect(canSaveScale(draft)).toBe(false)
  expect(canSaveScale({ ...draft, look: 'board' })).toBe(true)
  expect(changedView(type, saved, draft)).toBe(false)
  expect(
    editView(type, saved, { ...draft, look: 'calendar' }, 'Days')?.schedule,
  ).toEqual({ layout: 'calendar', zoom: 'month' })
})

test('settings that this page cannot show go back as they came', () => {
  const saved: SavedView = {
    ...base,
    groupBy: { property: 'assignee' },
    schedule: { layout: 'gantt', colorBy: { property: 'assignee' } },
  }
  const read = openView(type, saved)
  expect(read.query.group).toEqual([])
  expect(read.display.color).toBeUndefined()
  expect(editView(type, saved, read, 'Renamed')).toMatchObject({
    groupBy: saved.groupBy,
    schedule: saved.schedule,
  })
  const stale: SavedView = {
    ...base,
    stale: true,
    groupBy: { fieldId: 'gone' },
    schedule: { layout: 'gantt', colorBy: { fieldId: 'gone' } },
  }
  const cleaned = editView(type, stale, openView(type, stale), 'Cleaned')
  expect(cleaned).not.toHaveProperty('groupBy')
  expect(cleaned?.schedule).toEqual({ layout: 'gantt' })
})

test('unrepresented orders stay on the server and do not allow manual ranking', () => {
  for (const order of [
    { fieldSorts: [{ property: 'created_at', direction: 'asc' }] },
    { fieldSorts: [{ property: 'manual', direction: 'desc' }] },
    { formulaSort: { fieldId: 'score', direction: 'desc' } },
  ] satisfies Partial<SavedView>[]) {
    const saved = { ...base, ...order }
    const draft = openView(type, saved)
    expect(draft.query.sort).toEqual([])
    expect(isSorted(type, saved, draft)).toBe(true)
    expect(viewQuestion('apollo', type, saved, draft, [])).toMatchObject({
      viewId: saved.id,
      sorts: [],
    })
  }
})

test('lanes and limits belong to a board by status', () => {
  const steps: RecordType = {
    ...type,
    workflow: {
      statuses: [{ id: 'open', name: 'Open', category: 'todo' }],
      transitions: [],
    },
  }
  const limits = [{ statusId: 'open', limit: 3 }]
  const draft: ViewState = {
    ...openView(steps),
    look: 'board',
    lane: 'field/priority',
    limits,
  }
  const saved = savedDraft(draft, steps)
  const board = {
    swimlaneBy: { fieldId: 'priority' },
    columnLimits: limits,
  }
  expect(saved.board).toEqual(board)
  expect(openView(steps, saved)).toEqual(draft)
  expect(changedView(steps, saved, draft)).toBe(false)
  // Everything taken away has to be said. A missing board keeps what is there.
  const plain = { ...draft, lane: undefined, limits: [] }
  expect(editView(steps, saved, plain, 'Board')).toMatchObject({
    board: {},
    replaceCriteria: true,
  })
  const reader = { ...saved, canReplaceCriteria: false }
  expect(canSaveView(steps, reader, plain)).toBe(false)
  expect(canSaveView(steps, reader, { ...draft, look: 'table' })).toBe(false)
  expect(editView(steps, reader, draft, 'Renamed')?.board).toEqual(board)
  // Other columns have neither.
  const byPriority = {
    ...draft,
    query: { ...draft.query, group: ['field/priority'] },
  }
  for (const other of [byPriority, { ...draft, look: 'table' as const }])
    expect(editView(steps, saved, other, 'Board')).not.toHaveProperty('board')
  // An old view keeps only what still exists.
  const stale: SavedView = {
    ...saved,
    stale: true,
    board: {
      swimlaneBy: { fieldId: 'gone' },
      columnLimits: [...limits, { statusId: 'gone', limit: 1 }],
    },
  }
  expect(
    editView(steps, stale, openView(steps, stale), 'Cleaned')?.board,
  ).toEqual({ columnLimits: limits })
})

test('sprints filter only the types that people plan, also the active ones', () => {
  const planned: RecordType = { ...type, inSprints: true }
  for (const row of [
    {
      id,
      fieldId: 'sprint',
      operator: 'anyOf',
      values: [{ kind: 'id', id: 'active' }, option],
    },
    { id, fieldId: 'sprint', operator: 'noneOf', values: [option] },
    { id, fieldId: 'sprint', operator: 'empty' },
    { id, fieldId: 'sprint', operator: 'notEmpty' },
  ] as const)
    roundTrip(row, planned)
  const draft = filtered(
    { match: 'all', items: [{ id, fieldId: 'sprint', operator: 'empty' }] },
    planned,
  )
  expect(quickFilter(planned, draft)).toEqual({
    property: 'sprint',
    operator: 'is_empty',
  })
  // For another type the condition stays on the server as it is.
  const saved = savedDraft(draft, planned)
  expect(openView(type, saved).foreign).toBe(true)
  expect(canFilter(type, 'sprint')).toBe(false)
  expect(sortKey(planned, 'sprint')).toBeUndefined()
  expect(groupBy(planned, 'sprint')).toBeUndefined()
})
