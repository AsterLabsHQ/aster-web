import { expect, it } from 'vitest'
import {
  applyPatch,
  decimalText,
  describeRecord,
  toRecordChange,
} from '../../domains/work-items/src/record/definition'
import type {
  RecordDetail,
  RecordEvent,
  RecordField,
  RecordType,
} from '../../domains/work-items/src/record/api'
import { arrange } from '../../domains/work-items/src/layout'
import { isAmount } from '../../domains/work-items/src/fields/numbers'
import type {
  WorkItemField,
  WorkItemValue,
} from '../../domains/work-items/src/types'
import { typedTag } from '../../domains/work-items/src/fields/words'
import { changedValues } from '../../domains/work-items/src/fields'
import { withEdit } from '../../domains/work-items/src/values'
import {
  mergeByTime,
  stepsOf,
} from '../../domains/work-items/src/record/history'
import { history, members, record, recordForm } from '../browser/records'
import {
  peopleOf,
  toMention,
} from '../../domains/work-items/src/record/members'

it('distinguishes agents in work item pickers, names and mentions', async () => {
  const person = { id: 'maya', name: 'Maya', kind: 'human' } as const
  const agent = { id: 'review', name: 'Reviewer', kind: 'agent' } as const
  const people = peopleOf([person, agent], person.id)
  expect(people.find(person.id)?.agent).toBe(false)
  expect(
    await people.search('review', new AbortController().signal),
  ).toMatchObject([{ id: agent.id, agent: true }])
  expect([person, agent].map(toMention).map(({ kind }) => kind)).toEqual([
    'member',
    'agent',
  ])
})

const names = { owner: 'Assignee', schedule: 'Schedule', estimate: 'Estimate' }
const story: RecordType = {
  id: 'story',
  name: 'Story',
  isTask: false,
  fields: [],
}
const detail = {
  record,
  members,
  fields: recordForm.fields as unknown as RecordField[],
} as unknown as RecordDetail
const text = (value: string): WorkItemValue => ({ kind: 'text', text: value })
const one = (id: string, value: WorkItemValue | undefined) => ({
  values: new Map([[id, value]]),
})
function withField(field: Partial<RecordField>, value?: unknown) {
  return {
    ...detail,
    record: {
      ...detail.record,
      values: value === undefined ? {} : { f: value },
    },
    fields: [{ id: 'f', name: 'F', kind: 'text', readOnly: false, ...field }],
  } as RecordDetail
}

it('writes a number digit for digit', () => {
  expect(
    [0, -1.5, 1e21, 1.25e22, 1e-7, -1.25e-7, 123456789.125].map(decimalText),
  ).toEqual([
    '0',
    '-1.5',
    '1000000000000000000000',
    '12500000000000000000000',
    '0.0000001',
    '-0.000000125',
    '123456789.125',
  ])
})

it('takes no number that the server would round', () => {
  for (const value of ['123456789012345', '-0.123456', '123456789.123456'])
    expect(isAmount(value, undefined), value).toBe(true)
  for (const value of ['1234567890.123456', '1234567890123456', '1e3'])
    expect(isAmount(value, undefined), value).toBe(false)
})

it('shows the fields of the form with their values', () => {
  const { item, fields, statuses, readOnly } = describeRecord(
    detail,
    story,
    names,
    false,
  )
  // What the page has nothing for stays out.
  expect(fields.map(({ name, type }) => [name, type.kind])).toEqual([
    ['Area', 'options'],
    ['Due', 'date'],
    ['Effort', 'number'],
    ['Share', 'number'],
    ['Urgent', 'flag'],
    ['Notes', 'text'],
    ['Score', 'number'],
    ['Link', 'text'],
    ['Reviewers', 'person'],
    ['Goal', 'text'],
    ['Labels', 'tags'],
  ])
  expect(fields.find(({ name }) => name === 'Score')?.readOnly).toBe(true)
  expect(fields.find(({ name }) => name === 'Reviewers')?.required).toBe(true)
  expect(fields.find(({ name }) => name === 'Area')?.type).toEqual({
    kind: 'options',
    multiple: false,
    options: [
      { id: 'web', label: 'Web', hue: 'purple' },
      { id: 'app', label: 'App', hue: 'teal' },
    ],
  })
  expect(item).toMatchObject({ key: 'STORY-42', status: 'open' })
  expect(Object.fromEntries(item.values)).toEqual({
    'field/area': { kind: 'ids', ids: ['web'] },
    'field/due': {
      kind: 'dates',
      start: { year: 2027, month: 3, day: 5 },
      end: undefined,
    },
    'field/effort': text('90'),
    'field/share': text('0.5'),
    'field/urgent': { kind: 'flag', on: true },
    'field/notes': text('Finance needs the file **every Friday**.'),
    'field/labels': { kind: 'ids', ids: ['Export'] },
    'field/score': text('12.50'),
    'field/link': text('https://example.com/plan'),
    'field/reviewers': { kind: 'ids', ids: ['liam'] },
  })
  // Only what the workflow allows next.
  expect(statuses.map(({ label, hue }) => [label, hue])).toEqual([
    ['Open', 'gray'],
    ['In progress', 'blue'],
  ])
  expect(readOnly).toEqual({ title: false, status: false })
})

it('paints every status in the color that the project published last', () => {
  const published = {
    ...story,
    workflow: {
      ...record.workflow,
      statuses: record.workflow.statuses.map((status) => ({
        ...status,
        color: status.id === 'doing' ? 'orange' : 'purple',
      })),
    },
  }
  const hues = (statusColor?: string) =>
    describeRecord(
      {
        ...detail,
        record: {
          ...detail.record,
          ...(statusColor !== undefined && { statusColor }),
        },
      },
      published,
      names,
      false,
    ).statuses.map(({ hue }) => hue)
  // The answer to a change says nothing about colors.
  expect(hues()).toEqual(['purple', 'orange'])
  expect(hues('teal')).toEqual(['teal', 'orange'])
  // The type can have another workflow by now.
  expect(
    describeRecord(detail, story, names, false).statuses.map(({ hue }) => hue),
  ).toEqual(['gray', 'blue'])
})

it('uses available tag colors and keeps the usual hints for other colors', () => {
  const options = [
    { id: 'a', label: 'A', color: 'yellow' },
    { id: 'b', label: 'B', color: 'pink' },
    { id: 'c', label: 'C', color: 'mint' },
  ]
  const form = withField({ kind: 'multi_select', options }, ['b', 'c'])
  const workflow = {
    statuses: [
      { id: 'open', name: 'Open', category: 'todo', color: 'red' },
      { id: 'closed', name: 'Closed', category: 'done', color: 'brown' },
    ],
    transitions: [{ from: 'open', to: 'closed' }],
  } as const
  const type = { ...story, workflow }
  const { fields, statuses, item } = describeRecord(
    { ...form, record: { ...form.record, workflow } },
    type,
    names,
    false,
  )
  expect(fields.at(0)?.type).toMatchObject({
    options: [{ hue: 'yellow' }, { hue: 'gray' }, { hue: 'gray' }],
  })
  expect(item.values.get('field/f')).toEqual({ kind: 'ids', ids: ['b', 'c'] })
  expect(statuses.map(({ hue }) => hue)).toEqual(['red', 'green'])
})

it('takes every editor from a person who may only read', () => {
  const { fields, readOnly } = describeRecord(
    detail,
    { ...story, isTask: true },
    names,
    true,
  )
  expect(fields.every((field) => field.readOnly === true)).toBe(true)
  expect(readOnly).toEqual({ title: true, status: true })
  const flow = { ...detail, record: { ...detail.record, hasNodeFlow: true } }
  expect(describeRecord(flow, story, names, false).readOnly).toEqual({
    title: false,
    status: true,
  })
})

it('keeps the lines of a text and refuses a value of another kind', () => {
  const kind = (value: string) =>
    describeRecord(withField({}, value), story, names, false).fields[0]?.type
  expect(kind('one')).toEqual({ kind: 'text', format: 'line' })
  expect(kind('one\ntwo')).toEqual({ kind: 'text', format: 'paragraphs' })
  for (const [wrong, value] of [
    ['number', '5'],
    ['boolean', 'true'],
    ['multi_member', 'liam'],
    ['date_range', '2027-03-05'],
  ] as const)
    expect(() =>
      describeRecord(withField({ kind: wrong }, value), story, names, false),
    ).toThrow('RECORD_VALUE')
})

it('sends each kind in the form of the server', () => {
  const day = { year: 2027, month: 3, day: 5 }
  for (const [kind, value, raw] of [
    ['text', text('Go'), 'Go'],
    ['number', text('1.50'), 1.5],
    ['percentage', text('12.5'), 12.5],
    ['select', { kind: 'ids', ids: ['web'] }, 'web'],
    ['multi_select', { kind: 'ids', ids: ['web', 'app'] }, ['web', 'app']],
    ['member', { kind: 'ids', ids: ['liam'] }, 'liam'],
    ['boolean', { kind: 'flag', on: false }, false],
    ['date', { kind: 'dates', start: day }, '2027-03-05'],
    [
      'date_range',
      { kind: 'dates', start: day, end: day },
      { startDate: '2027-03-05', endDate: '2027-03-05' },
    ],
    ['url', undefined, null],
  ] as const)
    expect(
      toRecordChange(withField({ kind }), story, one('field/f', value)),
      kind,
    ).toEqual({ values: { f: raw } })
  // A range of the type needs both days.
  expect(
    toRecordChange(
      withField({ kind: 'date_range' }),
      story,
      one('field/f', { kind: 'dates', start: day }),
    ),
  ).toBeUndefined()
  expect(
    toRecordChange(detail, story, { title: 'New', status: 'doing' }),
  ).toEqual({ title: 'New', status: 'doing' })
})

it('asks for what a step to another status needs', () => {
  const doing = {
    ...detail,
    record: { ...detail.record, status: 'doing' },
  } as RecordDetail
  const { statuses } = describeRecord(doing, story, names, false)
  expect(statuses.map(({ id, form }) => [id, form?.name])).toEqual([
    ['doing', undefined],
    ['closed', 'Close the story'],
  ])
  const form = statuses[1]?.form
  expect(form?.fields.map(({ id, required }) => [id, required])).toEqual([
    ['field/reason', true],
    ['field/due', undefined],
    ['field/effort', undefined],
    ['field/labels', undefined],
    ['field/notes', undefined],
  ])
  // The fields start with what the item has.
  expect([...(form?.values.keys() ?? [])]).toEqual([
    'field/due',
    'field/effort',
    'field/labels',
    'field/notes',
  ])
  const values = new Map([
    ['field/reason', text('Shipped')],
    ['field/effort', undefined],
  ])
  expect(form?.from).toBe('doing')
  expect(
    toRecordChange(doing, story, { status: 'closed', from: 'doing', values }),
  ).toEqual({
    status: 'closed',
    transitionValues: { reason: 'Shipped', effort: null },
  })
  // The item is somewhere else now, or the workflow asks for nothing there any more.
  const later = [
    { ...doing, record: { ...doing.record, status: 'open' } },
    { ...doing, record: { ...doing.record, flowTransitions: [] } },
  ]
  for (const now of later)
    expect(
      toRecordChange(now, story, { status: 'closed', from: 'doing', values }),
    ).toBe('moved')
  // Without a status the same field is changed on the item itself.
  expect(toRecordChange(doing, story, one('field/effort', undefined))).toEqual({
    values: { effort: null },
  })
})

it('leaves out what the form of a step cannot show', () => {
  const flow = (...kinds: string[]) => ({
    ...detail,
    record: {
      ...detail.record,
      status: 'doing',
      values: { boolean: false },
      flowTransitions: [
        {
          from: 'doing',
          to: 'closed',
          form: {
            name: 'Close',
            fields: kinds.map((kind) => ({ id: kind, name: kind, kind })),
          },
        },
      ],
    },
  })
  const formOf = (...kinds: string[]) =>
    describeRecord(
      flow(...kinds) as unknown as RecordDetail,
      story,
      names,
      false,
    ).statuses[1]?.form
  expect(
    formOf('compound', 'text', 'formula')?.fields.map(({ id }) => id),
  ).toEqual(['field/text'])
  // What is off has a value, so it is not empty.
  expect(formOf('boolean')?.values.get('field/boolean')).toEqual({
    kind: 'flag',
    on: false,
  })
  // Then there is nothing to ask for.
  expect(formOf('compound')).toBeUndefined()
})

it('adds and removes one file, whatever else the field has by then', () => {
  const kept = withField({ kind: 'attachment' }, ['a', 'b'])
  const { fields, item } = describeRecord(kept, story, names, false)
  expect(fields[0]?.type).toEqual({ kind: 'files' })
  const field = 'field/f'
  const patch = (change: 'add' | 'remove', id: string) => ({
    files: { field, change, id },
  })
  expect(toRecordChange(kept, story, patch('add', 'c'))).toEqual({
    values: { f: ['a', 'b', 'c'] },
  })
  expect(toRecordChange(kept, story, patch('remove', 'a'))).toEqual({
    values: { f: ['b'] },
  })
  // A new file shows among those on their way until the server has it.
  expect(applyPatch(item, patch('add', 'c')).values).toEqual(item.values)
  expect(applyPatch(item, patch('remove', 'a')).values.get(field)).toEqual({
    kind: 'files',
    ids: ['b'],
  })
  const one = withField({ kind: 'attachment' }, ['a'])
  expect(toRecordChange(one, story, patch('remove', 'a'))).toEqual({
    values: { f: null },
  })
})

it('hides and closes fields by what the item holds now', () => {
  const see = (values: object, conditionValues = {}) =>
    describeRecord(
      {
        ...detail,
        conditionValues,
        record: { ...detail.record, values },
        fields: [
          { id: 'on', name: 'On', kind: 'boolean', readOnly: false },
          {
            id: 'why',
            name: 'Why',
            kind: 'text',
            readOnly: false,
            visibleWhen: { fieldId: 'on', equals: true },
            requiredWhen: { fieldId: 'phase', equals: 'late' },
            readOnlyWhen: { fieldId: 'phase', equals: 'done' },
          },
        ],
      } as unknown as RecordDetail,
      story,
      names,
      false,
    ).fields.find(({ id }) => id === 'field/why')
  // The item is newer than the values that came with its form.
  expect(see({}, { on: true })).toBeUndefined()
  expect(see({ on: false })).toBeUndefined()
  expect(see({ on: true })).toMatchObject({ required: false, readOnly: false })
  expect(see({ on: true }, { phase: 'late' })).toMatchObject({ required: true })
  expect(see({ on: true }, { phase: 'done' })).toMatchObject({ readOnly: true })
})

it('reads and writes formatted texts and tags', () => {
  const texts = withField({ kind: 'rich_text' }, '## Plan\n\n- one')
  const { fields, item } = describeRecord(texts, story, names, false)
  expect(fields[0]?.type).toEqual({ kind: 'text', format: 'formatted' })
  expect(item.values.get('field/f')).toEqual(text('## Plan\n\n- one'))
  // The lines and the spaces belong to the text.
  expect(
    toRecordChange(texts, story, one('field/f', text('a\n\n    b\n'))),
  ).toEqual({ values: { f: 'a\n\n    b\n' } })
  expect(toRecordChange(texts, story, one('field/f', undefined))).toEqual({
    values: { f: null },
  })
  const words = withField({ kind: 'tags' }, ['Mobile', 'mobile'])
  const tagged = describeRecord(words, story, names, false)
  expect(tagged.fields[0]?.type).toEqual({ kind: 'tags' })
  const ids = { kind: 'ids', ids: ['Mobile', 'mobile'] } as const
  expect(tagged.item.values.get('field/f')).toEqual(ids)
  expect(toRecordChange(words, story, one('field/f', ids))).toEqual({
    values: { f: ['Mobile', 'mobile'] },
  })
  expect(() =>
    describeRecord(withField({ kind: 'tags' }, 'Mobile'), story, names, false),
  ).toThrow('RECORD_VALUE')
})

it('takes a new tag as the server does', () => {
  expect(typedTag('  Mobile\tapp ', [])).toEqual({ word: 'Mobile app' })
  expect(typedTag('mobile', ['Mobile'])).toEqual({ word: 'mobile' })
  expect(typedTag(' Mobile ', ['Mobile'])).toBeUndefined()
  expect(typedTag(' \n', [])).toBeUndefined()
  // Signs, not units of UTF-16.
  expect(typedTag('😀'.repeat(64), [])).toEqual({ word: '😀'.repeat(64) })
  expect(typedTag('😀'.repeat(65), [])).toEqual({ problem: 'tooLong' })
  const many = Array.from({ length: 50 }, (_, index) => String(index))
  expect(typedTag('one more', many)).toEqual({ problem: 'full' })
})

it('forgets an edit that is back at the present value', () => {
  const before = new Map([['effort', text('90')]])
  const longer = withEdit(before, new Map(), 'effort', text('100'))
  expect([...longer]).toEqual([['effort', text('100')]])
  expect(withEdit(before, longer, 'effort', text('90')).size).toBe(0)
  expect(withEdit(before, new Map(), 'reason', undefined).size).toBe(0)
  expect([...withEdit(before, new Map(), 'effort', undefined)]).toEqual([
    ['effort', undefined],
  ])
})

it('sends only what a person really changed', () => {
  const fields: WorkItemField[] = [
    { id: 'line', name: 'Line', type: { kind: 'text', format: 'line' } },
    { id: 'long', name: 'Long', type: { kind: 'text', format: 'paragraphs' } },
    { id: 'flag', name: 'Flag', type: { kind: 'flag' } },
    { id: 'due', name: 'Due', type: { kind: 'date' } },
  ]
  const day = { year: 2027, month: 3, day: 5 }
  const before = new Map<string, WorkItemValue>([
    ['long', text('First\nSecond')],
    ['flag', { kind: 'flag', on: true }],
    ['due', { kind: 'dates', start: day }],
  ])
  const changed = (...edits: [string, WorkItemValue | undefined][]) =>
    Object.fromEntries(changedValues(fields, before, new Map(edits)))
  expect(changed()).toEqual({})
  expect(
    changed(
      ['line', text(' ')],
      ['long', text('First\nSecond')],
      ['flag', { kind: 'flag', on: true }],
      ['due', { kind: 'dates', start: { ...day } }],
    ),
  ).toEqual({})
  expect(
    changed(
      ['line', text(' Done ')],
      ['long', text(' \n')],
      ['flag', { kind: 'flag', on: false }],
      ['due', undefined],
    ),
  ).toEqual({
    line: text('Done'),
    long: undefined,
    flag: { kind: 'flag', on: false },
    due: undefined,
  })
  // Only a long text keeps the spaces before it.
  expect(changed(['long', text('  First')])).toEqual({ long: text('  First') })
})

it('keeps every minute of an estimate in hours', () => {
  const type = {
    ...story,
    overallSchedule: { dateRangeFieldId: 'span', estimateFieldId: 'f' },
  }
  for (const minutes of [0, 1, 29, 50, 90, 59_999, 525_599]) {
    const shown = describeRecord(
      withField({ kind: 'number' }, minutes),
      type,
      names,
      false,
    )
    expect(shown.fields[0]?.type).toEqual({ kind: 'number', unit: 'hours' })
    expect(
      toRecordChange(
        withField({ kind: 'number' }),
        type,
        one('field/f', shown.item.values.get('field/f')),
      ),
    ).toEqual({ values: { f: minutes } })
  }
})

it('sends the schedule of a task as a whole', () => {
  const task = { id: 'task', name: 'Task', isTask: true, fields: [] }
  const planned = {
    ...detail,
    fields: [],
    record: {
      ...detail.record,
      values: {},
      assigneeIds: ['liam', 'maya'],
      schedule: { startDate: '2027-03-01', estimateMinutes: 90 },
    },
  }
  const { item, fields } = describeRecord(planned, task, names, false)
  expect(fields.map(({ name }) => name)).toEqual(Object.values(names))
  expect(item.values.get('task/estimate')).toEqual(text('1.5'))
  const end = { year: 2027, month: 3, day: 9 }
  expect(
    toRecordChange(planned, task, one('task/schedule', { kind: 'dates', end })),
  ).toEqual({ schedule: { dueDate: '2027-03-09', estimateMinutes: 90 } })
  expect(
    toRecordChange(planned, task, one('task/estimate', undefined)),
  ).toEqual({ schedule: { startDate: '2027-03-01' } })
  expect(toRecordChange(planned, task, one('task/owner', undefined))).toEqual({
    assigneeIds: [],
  })
})

it('knows its fields in the layout of the project', () => {
  const groups = [{ id: 'why', name: 'Why', fieldIds: ['goal', 'parts'] }]
  const layout = [{ id: 'plan', name: 'Plan', groups }]
  const shown = describeRecord({ ...detail, layout }, story, names, false)
  const { rest, tabs } = arrange(shown.fields, shown.layout)
  expect(tabs[0]?.groups[0]?.fields).toMatchObject([{ name: 'Goal' }])
  expect(rest.map(({ name }) => name)).not.toContain('Goal')
})

it('shows the people of each role and sends all of them', () => {
  const roles = {
    ...detail,
    canAssignRoles: true,
    record: {
      ...detail.record,
      roleDefinitions: [
        { id: 'lead', name: 'Lead' },
        { id: 'tester', name: 'Tester', multiple: true },
      ],
      roleAssignments: { lead: ['maya'] },
    },
  }
  const field = (one: RecordDetail, name: string) =>
    describeRecord(one, story, names, false).fields.find(
      (shown) => shown.name === name,
    )
  expect(field(roles, 'Tester')).toMatchObject({
    type: { kind: 'person', multiple: true },
    readOnly: false,
  })
  // Only an administrator of the project decides that.
  expect(field({ ...roles, canAssignRoles: false }, 'Lead')).toMatchObject({
    type: { kind: 'person', multiple: false },
    readOnly: true,
  })
  const { item } = describeRecord(roles, story, names, false)
  expect(item.values.get('role/lead')).toEqual({ kind: 'ids', ids: ['maya'] })
  const sent = (id: string, value: WorkItemValue | undefined) =>
    toRecordChange(roles, story, one(id, value))
  expect(sent('role/tester', { kind: 'ids', ids: ['liam'] })).toEqual({
    roleAssignments: { lead: ['maya'], tester: ['liam'] },
  })
  expect(sent('role/lead', undefined)).toEqual({ roleAssignments: {} })
  expect(sent('field/goal', text('Fast'))).toEqual({
    values: { goal: 'Fast' },
  })
  const event = {
    id: 'e',
    type: 'work_item.roles_changed',
    occurredAt: '2026-12-01T09:00:00Z',
    actor: { id: 'maya', name: 'Maya Patel' },
    data: { roleIds: ['tester', 'gone'] },
  }
  expect(stepsOf(event, roles, story)).toEqual([
    { name: { field: 'Tester' }, icon: 'User' },
  ])
})

it('keeps all untouched entries when replacing role assignments', () => {
  const record = {
    ...detail.record,
    roleDefinitions: [{ id: 'lead', name: 'Lead' }],
    roleAssignments: { lead: ['maya'], tester: ['liam'], owner: [] },
  }
  expect(
    toRecordChange({ ...detail, record }, story, one('role/lead', undefined)),
  ).toEqual({ roleAssignments: { tester: ['liam'], owner: [] } })
  expect(
    toRecordChange({ ...detail, record }, story, one('role/tester', undefined)),
  ).toEqual({})
})

it('shows a change before the server answers', () => {
  const { item } = describeRecord(detail, story, names, false)
  const next = applyPatch(item, {
    title: 'Renamed',
    values: new Map([
      ['field/effort', undefined],
      ['field/goal', text('Ship it')],
    ]),
  })
  expect(next).toMatchObject({ title: 'Renamed', status: 'open' })
  expect(next.values.has('field/effort')).toBe(false)
  expect(next.values.get('field/goal')).toEqual(text('Ship it'))
  expect(item.values.get('field/effort')).toEqual(text('90'))
})

it('reads the history with the present fields of the type', () => {
  const notes = 'Finance needs the file.'
  const steps = history.map((event) =>
    stepsOf(event as RecordEvent, detail, story),
  )
  expect(steps.map((list) => list.length)).toEqual([1, 4, 0, 1])
  expect(steps[0]?.[0]).toMatchObject({
    name: { part: 'gridStatus' },
    value: {
      before: { kind: 'ids', ids: ['doing'] },
      after: { kind: 'ids', ids: ['open'] },
    },
  })
  expect(steps[1]).toMatchObject([
    { name: { part: 'gridTitle' }, value: { before: text('Export') } },
    {
      name: { field: 'Effort' },
      value: { before: undefined, after: text('90') },
    },
    { name: { field: 'Reviewers' } },
    { name: { field: 'Notes' }, value: { after: text(notes) } },
  ])
  // A kind that the page has nothing for has only its name.
  const parts = {
    ...history[1],
    changes: [
      { field: 'value', fieldId: 'parts', before: null, after: [{ count: 2 }] },
    ],
  }
  const [step] = stepsOf(parts as unknown as RecordEvent, detail, story)
  expect(step).toMatchObject({ name: { field: 'Parts' }, icon: 'Pencil' })
  expect(step).not.toHaveProperty('value')
})

it('says something about every event', () => {
  const event = {
    id: 'e',
    occurredAt: '2026-12-01T09:00:00Z',
    actor: { id: 'maya', name: 'Maya Patel' },
    data: {},
  }
  const texts = (more: Partial<RecordEvent>) =>
    stepsOf({ ...event, type: 'work_item.updated', ...more }, detail, story)
  const other = [{ text: 'historyOther', icon: 'Pencil' }]
  expect(texts({ type: 'work_item.something_new' })).toEqual(other)
  // The field is gone, or hidden from this person.
  expect(
    texts({ changes: [{ field: 'value', fieldId: 'gone', after: 1 }] }),
  ).toEqual(other)
  // The field had another kind then.
  expect(
    texts({
      changes: [{ field: 'value', fieldId: 'effort', before: 'x', after: 1 }],
    }),
  ).toEqual([{ name: { field: 'Effort' }, icon: 'Pencil' }])
  // An event of the past can come without its values.
  expect(texts({ type: 'work_item.status_changed' })).toEqual([
    { name: { part: 'gridStatus' }, icon: 'CircleCheck' },
  ])
  expect(
    texts({ type: 'task.assignees_changed', data: { assigneeIds: null } }),
  ).toEqual([{ name: { part: 'gridOwner' }, icon: 'User' }])
  // The contract leaves open what is inside, so nothing of it may break the page.
  for (const startDate of [null, '', '2027-03-01T00:00:00Z', 5])
    expect(
      texts({
        type: 'work_item.schedule_changed',
        data: { schedule: { startDate, estimateMinutes: null } },
      }),
    ).toEqual(other)
  // Only the part of the schedule that changed.
  expect(
    texts({
      type: 'work_item.schedule_changed',
      data: {
        previousSchedule: { startDate: '2027-03-01', estimateMinutes: 60 },
        schedule: { startDate: '2027-03-01', estimateMinutes: 90 },
      },
    }),
  ).toMatchObject([
    {
      name: { part: 'gridEstimate' },
      value: { before: text('1'), after: text('1.5') },
    },
  ])
})

it('merges two lists only as far as both were read', () => {
  const list = (times: readonly number[], from?: number) => ({
    items: times.map((at) => ({ at, item: at })),
    from,
  })
  expect(mergeByTime([list([1, 4]), list([2, 3])])).toEqual({
    items: [1, 2, 3, 4],
    behind: undefined,
  })
  // The second list can have something between 1 and 3.
  expect(mergeByTime([list([1, 4]), list([3, 5], 3)])).toEqual({
    items: [3, 4, 5],
    behind: 1,
  })
  expect(mergeByTime([list([4], 4), list([1, 3], 1)])).toEqual({
    items: [4],
    behind: 0,
  })
  // Nothing is known of a list whose first page was empty.
  expect(mergeByTime([list([1, 6]), list([], Infinity)])).toEqual({
    items: [],
    behind: 1,
  })
  // A page that shows nothing was read all the same.
  expect(mergeByTime([list([1, 6]), list([], 5)])).toEqual({
    items: [6],
    behind: 1,
  })
})
