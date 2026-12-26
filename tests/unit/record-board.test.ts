import { describe, expect, it } from 'vitest'
import { describeType } from '../../domains/work-items/src/record/definition'
import type {
  RecordGroup,
  RecordRow,
  RecordType,
} from '../../domains/work-items/src/record/api'
import {
  columnsOf,
  groupLayout,
  lanesOf,
  type Group,
} from '../../domains/work-items/src/records/groups'
import {
  cardChanges,
  gainsCard,
  mostMoved,
  moveTargets,
  placementOf,
  replaceValue,
  together,
  type Origin,
} from '../../domains/work-items/src/records/move'
import {
  groupBy,
  inGroup,
  laneBy,
  laneFields,
} from '../../domains/work-items/src/records/question'
import type { Translate } from '../../domains/work-items/src/fields/kind'
import type { WorkItemField } from '../../domains/work-items/src/types'
import { sectionWindows } from '../../packages/platform/src/windows'
import { record, recordForm } from '../browser/records'

const t = ((key: string) => key) as unknown as Translate
const type = {
  id: 'story',
  name: 'Story',
  isTask: false,
  fields: recordForm.fields.map((field) =>
    field.id === 'area'
      ? {
          ...field,
          options: [
            { id: 'web', label: 'Web', color: 'purple' },
            { id: 'app', label: 'App', color: 'teal' },
            { id: 'old', label: 'Old', color: 'gray', disabled: true },
          ],
        }
      : field,
  ),
  workflow: record.workflow,
} as unknown as RecordType
const schema = {
  ...describeType(
    type,
    { owner: 'Owner', schedule: 'Schedule', estimate: 'Estimate' },
    false,
  ),
  kind: 'Story',
  people: { all: [], find: () => undefined },
} as unknown as Parameters<typeof columnsOf>[1]
const people = [
  { id: 'maya', name: 'Maya Patel', kind: 'member' },
  { id: 'liam', name: 'Liam Chen', kind: 'member' },
] as Parameters<typeof columnsOf>[3]

function field(id: string): WorkItemField {
  const found = schema.fields.find((one) => one.id === 'field/' + id)
  if (!found) throw Error('BOARD_FIELD')
  return found
}
function columns(id: string, groups: readonly RecordGroup[]) {
  return columnsOf(type, schema, id, people, groups, t)
}
const summary = (groups: readonly Group[]) =>
  groups.map(({ value, title, count, accepts }) => [
    value,
    title,
    count,
    accepts,
  ])

describe('columns', () => {
  it('follow the workflow, keep empty steps and add the ones of an older workflow', () => {
    const shown = columns('status', [
      { key: 'doing', count: 3, statusName: 'In progress' },
      { key: 'waiting', count: 1, statusName: 'Waiting' },
    ])
    expect(summary(shown)).toEqual([
      ['open', 'Open', 0, true],
      ['doing', 'In progress', 3, true],
      ['closed', 'Closed', 0, true],
      ['waiting', 'Waiting', 1, true],
    ])
    // A new item cannot name its status.
    expect(shown.some(({ addable }) => addable === true)).toBe(false)
  })
  it('show a disabled option only while it is used, and never take a card there', () => {
    expect(summary(columns('field/area', [{ key: 'app', count: 2 }]))).toEqual([
      ['web', 'Web', 0, true],
      ['app', 'App', 2, true],
      [undefined, 'itemsNoValue', 0, true],
    ])
    const used = columns('field/area', [{ key: 'old', count: 1 }, { count: 4 }])
    expect(summary(used)).toEqual([
      ['web', 'Web', 0, true],
      ['app', 'App', 0, true],
      ['old', 'Old', 1, false],
      [undefined, 'itemsNoValue', 4, true],
    ])
  })
  it('keep a person who left, and offer no empty group for a required field', () => {
    const shown = columns('field/reviewers', [{ key: 'gone', count: 1 }])
    expect(summary(shown)).toEqual([
      ['liam', 'Liam Chen', 0, true],
      ['maya', 'Maya Patel', 0, true],
      ['gone', 'gone', 1, false],
    ])
  })
  it('never confuse a tag with the group without a value', () => {
    const shown = columns('field/labels', [
      { key: 'null', count: 1 },
      { count: 1 },
    ])
    expect(new Set(shown.map(({ id }) => id)).size).toBe(2)
  })
})

describe('the rows of a grouped table', () => {
  const groups = columns('field/area', [
    { key: 'web', count: 3 },
    { key: 'app', count: 2 },
  ])
  const [web, app] = groups
  it('leave out empty groups and find each head and item', () => {
    const { headings, size, at, ranges } = groupLayout(groups, [])
    expect(headings.map(({ index }) => index)).toEqual([0, 4])
    expect(size).toBe(7)
    expect([0, 3, 4, 6, 7].map((index) => at(index)?.group.title)).toEqual([
      'Web',
      'Web',
      'App',
      'App',
      undefined,
    ])
    expect(ranges(2, 6)).toEqual([
      { id: web?.id, start: 1, end: 3 },
      { id: app?.id, start: 0, end: 1 },
    ])
  })
  it('take no room for the items of a closed group', () => {
    const { size, ranges } = groupLayout(groups, [web?.id ?? ''])
    expect(size).toBe(4)
    expect(ranges(0, 4)).toEqual([{ id: app?.id, start: 0, end: 2 }])
  })
})

describe('the question of a group', () => {
  const question = {
    projectId: 'apollo',
    typeId: 'story',
    search: 'plan',
  } as unknown as Parameters<typeof inGroup>[0]
  it('adds one condition to the conditions of the list', () => {
    const area = groupBy(type, 'field/area')
    const urgent = groupBy(type, 'field/urgent')
    const labels = groupBy(type, 'field/labels')
    if (!area || !urgent || !labels) throw Error('BOARD_GROUP')
    expect(inGroup(question, type, area, 'web')).toEqual({
      ...question,
      filter: { fieldId: 'area', operator: 'any_of', value: ['web'] },
    })
    expect(inGroup(question, type, area, undefined).filter).toEqual({
      fieldId: 'area',
      operator: 'is_empty',
    })
    expect(inGroup(question, type, urgent, 'false').filter).toEqual({
      fieldId: 'urgent',
      operator: 'eq',
      value: false,
    })
    expect(inGroup(question, type, labels, 'Export').filter).toEqual({
      fieldId: 'labels',
      operator: 'contains',
      value: 'Export',
    })
    const status = { property: 'status' as const }
    const filter = { fieldId: 'area', operator: 'is_empty' as const }
    expect(
      inGroup({ ...question, filter }, type, status, 'open').filter,
    ).toEqual({
      all: [filter, { ...status, operator: 'any_of', value: ['open'] }],
    })
  })
  it('exists only for the fields that the server can count', () => {
    for (const id of ['effort', 'notes', 'score', 'due', 'link', 'parts'])
      expect(groupBy(type, 'field/' + id)).toBeUndefined()
    // Only a task has an owner of its own.
    expect(groupBy(type, 'status')).toEqual({ property: 'status' })
  })
})

const row = {
  id: 'one',
  title: 'One',
  status: 'open',
  revision: 'r1',
  canEdit: true,
  actions: { update: true, batchUpdate: true, transition: true },
  writableFieldIds: ['area', 'labels'],
  batchAllowed: true,
  targets: [
    { status: 'doing', allowed: true },
    { status: 'closed', allowed: true, requiresForm: true, willArchive: true },
  ],
} as unknown as RecordRow
function origin(
  from: Group | undefined,
  more: Partial<RecordRow> = {},
): Origin {
  if (!from) throw Error('BOARD_COLUMN')
  return { row: { ...row, ...more }, from, value: undefined }
}

describe('moving a card', () => {
  const statuses = columns('status', [{ key: 'open', count: 2 }])
  const [open, doing, closed] = statuses
  const areas = columns('field/area', [{ key: 'old', count: 1 }])
  function reasons(
    field: string,
    groups: Group[],
    from: Origin[],
    sorted = false,
  ) {
    const { columns, rankReason } = moveTargets(field, groups, from, sorted, t)
    return [
      ...groups.map(({ id }) => {
        const target = columns.get(id)
        return target === 'allowed' ? target : target?.reason
      }),
      rankReason,
    ]
  }
  it('goes where the server lets it', () => {
    expect(reasons('status', statuses, [origin(open)])).toEqual([
      'allowed',
      'allowed',
      'allowed',
      undefined,
    ])
    expect(
      reasons('status', statuses, [origin(open, { targets: [] })]),
    ).toEqual(['allowed', 'itemsNoStep', 'itemsNoStep', undefined])
    // Within a sorted column there is nothing to choose.
    expect(reasons('status', statuses, [origin(open)], true)).toEqual([
      'itemsSortedOrder',
      'allowed',
      'allowed',
      'itemsSortedOrder',
    ])
  })
  it('needs the rights for a batch when several cards move', () => {
    const others = [
      origin(open),
      origin(open, { id: 'two', batchAllowed: false }),
    ]
    expect(reasons('status', statuses, others).slice(1, 3)).toEqual([
      'itemsNoStep',
      'itemsNoStep',
    ])
    const many = Array.from({ length: mostMoved + 1 }, () => origin(open))
    expect(new Set(reasons('status', statuses, many))).toEqual(
      new Set(['itemsMoveLimit']),
    )
  })
  it('is refused for a node workflow, a retired option and a protected field', () => {
    const nodes = origin(open, { hasNodeFlow: true })
    expect(new Set(reasons('status', statuses, [nodes]))).toEqual(
      new Set(['itemsNodeMove']),
    )
    const [web] = areas
    expect(reasons('field/area', areas, [origin(web)]).slice(0, 3)).toEqual([
      'allowed',
      'allowed',
      'itemsRetiredGroup',
    ])
    expect(
      reasons('field/area', areas, [origin(web, { writableFieldIds: [] })])[1],
    ).toBe('recordForbidden')
  })
  it('tells which steps ask for a form or archive the item', () => {
    if (!doing || !closed) throw Error('BOARD_COLUMN')
    expect(cardChanges([origin(open)], undefined, doing)).toEqual({
      changes: [{ id: 'one', patch: { status: 'doing' } }],
      forms: [],
      archiveIds: [],
    })
    expect(cardChanges([origin(open)], undefined, closed)).toMatchObject({
      forms: ['one'],
      archiveIds: ['one'],
    })
    expect(cardChanges([origin(closed)], undefined, closed).changes).toEqual([])
  })
  it('replaces only the value of its own column', () => {
    const labels = field('reviewers')
    const before = { kind: 'ids', ids: ['maya', 'liam'] } as const
    expect(replaceValue(labels, before, 'maya', 'noor')).toEqual({
      kind: 'ids',
      ids: ['noor', 'liam'],
    })
    // The other column has the item already.
    expect(replaceValue(labels, before, 'maya', 'liam')).toEqual({
      kind: 'ids',
      ids: ['liam'],
    })
    expect(replaceValue(labels, before, 'maya', undefined)).toEqual({
      kind: 'ids',
      ids: ['liam'],
    })
    expect(
      replaceValue(field('urgent'), undefined, undefined, 'false'),
    ).toEqual({
      kind: 'flag',
      on: false,
    })
  })
  it('counts a card once in each column', () => {
    const shown = columns('field/reviewers', [])
    const [liam, maya] = shown
    if (!liam || !maya) throw Error('BOARD_COLUMN')
    const both = { kind: 'ids', ids: ['maya', 'liam'] } as const
    expect(gainsCard(both, maya, liam)).toBe(false)
    expect(gainsCard({ kind: 'ids', ids: ['maya'] }, maya, liam)).toBe(true)
  })
})

describe('the place of a move', () => {
  const rows = ['a', 'b', 'c', 'd'].map((id) => ({ ...row, id }))
  const read = (start: number, end: number) =>
    Promise.resolve(rows.slice(start, end))
  function place(
    at: Parameters<typeof placementOf>[0]['place'],
    cardIds: readonly string[],
    count = rows.length,
  ) {
    const move = { place: at, cardIds } as Parameters<typeof placementOf>[0]
    return placementOf(move, count, read)
  }
  it('names one neighbor that stays', async () => {
    const between = { kind: 'between', before: 'b', after: 'a' } as const
    expect(await place(between, ['x'])).toEqual({ beforeId: 'b' })
    expect(await place(between, ['b'])).toEqual({ afterId: 'a' })
    expect(await place(between, ['a', 'b'])).toBeUndefined()
    expect(await place({ kind: 'start' }, ['a', 'b'])).toEqual({
      beforeId: 'c',
    })
    expect(await place({ kind: 'end' }, ['d'])).toEqual({ afterId: 'c' })
  })
  it('names nobody in an empty or a sorted column', async () => {
    expect(await place({ kind: 'start' }, ['a'], 0)).toBeUndefined()
    expect(await place({ kind: 'sorted' }, ['a'])).toBeUndefined()
  })
})

it('eight columns in sight ask for one window each, and hidden ones for none', () => {
  const sections = Array.from({ length: 12 }, (_, index) => ({
    id: String(index),
    question: index,
    total: index === 3 ? 0 : 1000,
    start: 0,
    end: index < 8 ? 12 : 0,
  }))
  const asked = sectionWindows(sections, 100)
  expect(asked.map(({ section, index }) => [section, index])).toEqual(
    [0, 1, 2, 4, 5, 6, 7].map((id) => [String(id), 0]),
  )
})

describe('lanes', () => {
  const lanes = (id: string, swimlanes: readonly RecordGroup[]) =>
    lanesOf(
      type,
      schema,
      id,
      people,
      {
        configRevision: 1,
        total: 5,
        unreadable: 0,
        groups: [],
        swimlanes,
        cells: [
          { statusId: 'open', laneKey: 'web', count: 2 },
          { statusId: 'doing', laneKey: 'web', count: 1 },
          { statusId: 'open', count: 2 },
        ],
      },
      t,
    )
  it('hold the count of each column, and stay while they are empty', () => {
    const shown = lanes('field/area', [{ key: 'web', count: 3 }, { count: 2 }])
    expect(summary(shown)).toEqual([
      ['web', 'Web', 3, true],
      ['app', 'App', 0, true],
      [undefined, 'itemsNoValue', 2, true],
    ])
    const [open, doing] = columns('status', [])
    expect(
      shown.map(({ counts }) => [
        counts.get(open?.id ?? ''),
        counts.get(doing?.id ?? ''),
      ]),
    ).toEqual([
      [2, 1],
      [undefined, undefined],
      [2, undefined],
    ])
  })
  it('leave out the people without work', () => {
    expect(
      summary(lanes('field/reviewers', [{ key: 'maya', count: 1 }])),
    ).toEqual([['maya', 'Maya Patel', 1, true]])
  })
  it('need people or one flat choice', () => {
    expect(laneBy(type, 'field/area')).toEqual({ fieldId: 'area' })
    for (const id of ['status', 'type', 'field/labels', 'field/urgent', 'gone'])
      expect(laneBy(type, id)).toBeUndefined()
    const task = { ...type, isTask: true }
    expect(laneFields(task, 'Assignee').map(({ name }) => name)).toEqual([
      'Assignee',
      'Area',
    ])
    const nested = {
      ...type,
      fields: type.fields.map((one) =>
        one.id === 'area'
          ? { ...one, options: [{ id: 'a', label: 'A', parentId: 'b' }] }
          : one,
      ),
    }
    expect(laneBy(nested, 'field/area')).toBeUndefined()
  })
  it('change with the column in one patch', () => {
    const values = new Map([['field/area', undefined]])
    expect(
      together([
        { id: 'a', patch: { status: 'doing' } },
        { id: 'b', patch: { status: 'doing' } },
        { id: 'a', patch: { values } },
      ]),
    ).toEqual([
      { id: 'a', patch: { status: 'doing', values } },
      { id: 'b', patch: { status: 'doing' } },
    ])
  })
})
