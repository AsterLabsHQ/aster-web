import { expect, test } from 'vitest'
import type {
  PanoramaView,
  SourceFilter,
  SourceType,
} from '../../domains/panoramas/src/data/api'
import {
  fieldsFor,
  remap,
  sourceKey,
  suggestions,
} from '../../domains/panoramas/src/edit/columns'
import {
  criteriaOf,
  filterFields,
  writeFilter,
} from '../../domains/panoramas/src/edit/filters'
import {
  conflicted,
  inputOf,
  openDraft,
  removeSource,
} from '../../domains/panoramas/src/edit/model'

const alpha = { projectId: 'a', typeId: 'task' }
const beta = { projectId: 'b', typeId: 'issue' }
const estimate = { name: 'Estimate', kind: 'number' }
const total = { name: 'Total', kind: 'formula' }
const task: SourceType = {
  id: alpha.typeId,
  name: 'Task',
  isTask: true,
  fields: [
    { ...estimate, id: 'hours' },
    { ...total, id: 'total', formula: { resultKind: 'number' } },
    { id: 'progress', name: 'Progress', kind: 'number' },
    { id: 'private', name: 'Notes', kind: 'text' },
    { id: 'done', name: 'Finished', kind: 'boolean' },
    {
      id: 'state',
      name: 'State',
      kind: 'select',
      options: [{ id: 'open', label: 'Open' }],
    },
  ],
  publicFilterFieldIds: ['hours', 'done', 'state'],
}
const issue: SourceType = {
  id: beta.typeId,
  name: 'Issue',
  isTask: false,
  fields: [
    { ...estimate, id: 'estimate' },
    { ...total, id: 'total', formula: { resultKind: 'text' } },
    { id: 'progress', name: 'Progress', kind: 'percentage' },
    { id: 'hours', name: 'Time', kind: 'number' },
  ],
}

const catalog = new Map([
  [sourceKey(alpha), task],
  [sourceKey(beta), issue],
])
const sources = [alpha, beta]
const hours = { ...alpha, fieldId: 'hours' }
const mappings = [hours, { ...beta, fieldId: 'estimate' }]
const column = {
  name: 'Estimate',
  mappings,
  id: 'existing',
  operationsKind: 'number' as const,
}
const filter: SourceFilter = {
  any: [
    { fieldId: 'hours', operator: 'lt', value: 4 },
    { fieldId: 'done', operator: 'eq', value: false },
  ],
}
const saved = {
  id: 'view',
  name: 'Weekly',
  spaceId: 'somewhere',
  visibility: 'private',
  revision: 'shown',
  canEdit: true,
  canManageAccess: false,
  canDelete: true,
  sources: [{ ...alpha, filter }, beta],
  columns: [column],
  workloadTimelineDefaults: { scope: 'personal' },
  defaultOperations: { sortColumnId: 'existing' },
  sort: 'created_desc',
} as const satisfies PanoramaView & {
  workloadTimelineDefaults: unknown
  sort: string
}

test('suggestions require one unambiguous name and kind on every type, including formula result kind', () => {
  const matched = { name: 'Estimate', mappings }
  expect(suggestions(catalog, sources, [])).toEqual([matched])
  expect(
    suggestions(catalog, sources, [{ ...matched, key: 'selected' }]),
  ).toEqual([])
  const ambiguous = {
    ...task,
    fields: [...task.fields, { ...estimate, id: 'same' }],
  }
  const changed = new Map(catalog).set(sourceKey(alpha), ambiguous)
  expect(suggestions(changed, sources, [])).toEqual([])
  expect(
    suggestions(catalog, [...sources, { ...beta, typeId: 'new' }], []),
  ).toEqual([])
})

test('remapping offers only compatible fields and changes one source at a time', () => {
  const draft = { ...column, key: column.id }
  expect(fieldsFor(catalog, draft, beta).map(({ name }) => name)).toEqual([
    'Estimate',
    'Time',
  ])
  const next = remap(draft, beta, 'hours')
  expect(next.mappings).toEqual([hours, { ...beta, fieldId: 'hours' }])
  expect(remap(next, beta, undefined).mappings).toEqual([hours])
  expect(column.mappings).toEqual(mappings)
})

test('creation sends trimmed names, selected types and only mapped data, with stable new column IDs', () => {
  const draft = {
    ...openDraft(undefined, 'home'),
    name: '  Work  ',
    sources: [{ ...alpha, selected: task }, beta],
    columns: [{ name: ' Estimate ', mappings, key: 'new' }],
  }
  expect(inputOf(undefined, draft, catalog)).toEqual({
    name: 'Work',
    spaceId: 'home',
    visibility: 'private',
    scope: 'condition',
    sources,
    columns: [{ name: 'Estimate', id: 'new', mappings }],
  })
  expect(inputOf(undefined, { ...draft, sources: [] }, catalog)).toBeUndefined()
  expect(
    inputOf(
      undefined,
      { ...draft, columns: [{ key: 'blank', name: '', mappings: [] }] },
      catalog,
    ),
  ).toBeUndefined()
})

test('editing changes only the sections requested and binds the opening revision', () => {
  const draft = openDraft(saved, 'other')
  expect(inputOf(saved, { ...draft, name: ' Now ' }, catalog)).toEqual({
    revision: 'shown',
    name: 'Now',
  })
  const [existing] = draft.columns
  if (!existing) throw Error('Expected a mapped column')
  expect(
    inputOf(
      saved,
      {
        ...draft,
        columns: [
          { ...existing, name: 'Time' },
          { name: 'Also', mappings: [hours], key: 'local-only' },
        ],
      },
      catalog,
    ),
  ).toEqual({
    revision: 'shown',
    columns: [
      { id: 'existing', name: 'Time' },
      { name: 'Also', mappings: [hours] },
    ],
  })
  expect(inputOf(saved, { ...draft, columns: [] }, catalog)).toEqual({
    revision: 'shown',
    columns: [],
  })
})

test('the editor keeps the entered name and blocks a stale or no longer editable view', () => {
  const latest = { ...saved, revision: 'changed', name: 'Now' }
  const draft = { ...openDraft(saved, 'home'), name: 'My edit' }
  expect(conflicted(saved, latest)).toBe(true)
  expect(conflicted(saved, undefined)).toBe(true)
  expect(conflicted(saved, { ...saved, canEdit: false })).toBe(true)
  expect(conflicted(saved, saved)).toBe(false)
  expect(draft.name).toBe('My edit')
  expect(inputOf(saved, draft, catalog)).toEqual({
    revision: 'shown',
    name: 'My edit',
  })
})

test('public field filters retain types, choice IDs, group match and false', () => {
  expect(filterFields(task).map(({ id }) => id)).toEqual([
    'hours',
    'done',
    'state',
  ])
  const existing = criteriaOf(task, filter)
  if (!existing) throw Error('Expected editable filter')
  expect(writeFilter(task, existing)).toEqual(filter)
  expect(
    writeFilter(task, {
      match: 'all',
      rows: [
        { fieldId: 'state', op: 'eq', input: 'open' },
        { fieldId: 'done', op: 'is_set', input: 'false' },
      ],
    }),
  ).toEqual({
    all: [
      { fieldId: 'state', operator: 'eq', value: 'open' },
      { fieldId: 'done', operator: 'is_set' },
    ],
  })
  expect(writeFilter(issue, existing)).toBeUndefined()
  for (const row of [
    { fieldId: 'state', op: 'eq', input: 'Open' },
    { fieldId: 'hours', op: 'eq', input: '9007199254740993' },
    { fieldId: 'private', op: 'is_set', input: '' },
  ] as const) {
    const sources = [
      { ...alpha, criteria: { match: 'all' as const, rows: [row] } },
    ]
    expect(
      inputOf(saved, { ...openDraft(saved, 'home'), sources }, catalog),
    ).toBeUndefined()
  }
})

test('unavailable filters must be repaired explicitly, while unfamiliar trees remain untouched', () => {
  const unavailable = {
    ...saved,
    sources: [{ ...alpha, unavailable: true }, beta],
  }
  const draft = openDraft(unavailable, 'home')
  expect(inputOf(unavailable, { ...draft, name: 'New' }, catalog)).toEqual({
    revision: 'shown',
    name: 'New',
  })
  expect(
    inputOf(
      unavailable,
      { ...draft, sources: draft.sources.slice(0, 1) },
      catalog,
    ),
  ).toBeUndefined()
  const nested = { all: [filter] }
  expect(criteriaOf(task, nested)).toBeUndefined()
  const view = { ...saved, sources: [{ ...alpha, filter: nested }, beta] }
  const edited = removeSource(openDraft(view, 'home'), beta)
  expect(inputOf(view, edited, catalog)).toEqual({
    revision: 'shown',
    sources: [{ ...alpha, filter: nested }],
    columns: [{ id: 'existing', mappings: [hours] }],
  })
})
