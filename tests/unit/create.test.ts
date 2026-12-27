import { expect, it } from 'vitest'
import {
  describeCreateForm,
  titleField,
  toNewRecord,
} from '../../domains/work-items/src/create/definition'
import type {
  RecordCreateForm,
  RecordType,
} from '../../domains/work-items/src/record/api'
import type { WorkItemValue } from '../../domains/work-items/src/types'
import { changedValues } from '../../domains/work-items/src/fields'
import { settleEdits } from '../../domains/work-items/src/values'
import { createForms } from '../browser/creates'

const names = { owner: 'Assignee', schedule: 'Schedule', estimate: 'Estimate' }
const story: RecordType = {
  id: 'story',
  name: 'Story',
  isTask: false,
  fields: [],
}
const form = createForms.story as unknown as RecordCreateForm
const text = (value: string): WorkItemValue => ({ kind: 'text', text: value })
const urgent = (on: boolean) =>
  new Map<string, WorkItemValue>([['field/urgent', { kind: 'flag', on }]])
type Field = RecordCreateForm['fields'][number]
// Most projects ask for no roles.
const noRoles = { canAssignRoles: false, requiredRoleIds: [] }
// The page has nothing for this kind yet.
const parts = (more: Partial<Field>): Field => ({
  id: 'parts',
  name: 'Parts',
  kind: 'compound',
  readOnly: false,
  ...more,
})

const nameOf = ({ name }: { readonly name: string }) => name

it('shows what a person can fill in, with what the project suggests', () => {
  const { suggested, fieldsFor, missingFor } = describeCreateForm(
    form,
    story,
    names,
  )
  // The server computes the score.
  expect(fieldsFor(suggested).map(({ name }) => name)).toEqual([
    'Area',
    'Urgent',
    'Reason',
    'Period',
    'Effort',
    'Notes',
    'Files',
  ])
  expect(Object.fromEntries(suggested)).toEqual({
    'field/area': { kind: 'ids', ids: ['web'] },
    'field/effort': text('3'),
  })
  expect(missingFor(suggested)).toEqual([])
})

it('asks for a field because of another one', () => {
  const { fieldsFor } = describeCreateForm(form, story, names)
  const isRequired = (values: ReadonlyMap<string, WorkItemValue>) =>
    fieldsFor(values).find(({ name }) => name === 'Reason')?.required
  expect(isRequired(urgent(true))).toBe(true)
  expect(isRequired(urgent(false))).toBe(false)
  // The form shows the field, so its first value says nothing any more.
  expect(isRequired(new Map())).toBe(false)
})

it('hides and closes fields because of others', () => {
  const yes = (fieldId: string) => ({ fieldId, equals: true })
  const flag = (id: string, more: Partial<Field> = {}): Field => ({
    id,
    name: id,
    kind: 'boolean',
    readOnly: false,
    ...more,
  })
  const { suggested, fieldsFor, missingFor } = describeCreateForm(
    {
      ...noRoles,
      configRevision: 1,
      fields: [
        flag('a'),
        flag('b', { visibleWhen: yes('a') }),
        flag('c', { readOnlyWhen: yes('b'), required: true }),
        parts({ required: true, visibleWhen: yes('b') }),
      ],
    },
    story,
    names,
  )
  const on = { kind: 'flag', on: true } as const
  const edits = (...ids: string[]) =>
    new Map(ids.map((id) => ['field/' + id, on] as const))
  const look = (...ids: string[]) => {
    const { values, fields } = settleEdits(suggested, edits(...ids), fieldsFor)
    return {
      open: fields.filter(({ readOnly }) => readOnly !== true).map(nameOf),
      values: [...values.keys()],
      missing: missingFor(values),
    }
  }
  expect(look()).toEqual({ open: ['a', 'c'], values: [], missing: [] })
  expect(look('a', 'b')).toEqual({
    open: ['a', 'b'],
    values: ['field/a', 'field/b'],
    missing: ['Parts', 'c'],
  })
  // What somebody wrote before the field closed does not count.
  expect(look('a', 'b', 'c').values).toEqual(['field/a', 'field/b'])
  // A hidden field decides nothing, so the next one is open again.
  expect(look('b', 'c')).toEqual({
    open: ['a', 'c'],
    values: ['field/c'],
    missing: [],
  })
})

it('knows conditions on options and on fields outside the form', () => {
  const required = (equals: string, fieldId: string) =>
    describeCreateForm(
      {
        ...noRoles,
        configRevision: 1,
        conditionValues: { phase: 'draft', area: 'api' },
        fields: [
          {
            id: 'area',
            name: 'Area',
            kind: 'select',
            readOnly: false,
            options: [{ id: 'web', label: 'Web' }],
          },
          {
            id: 'reason',
            name: 'Reason',
            kind: 'text',
            readOnly: false,
            requiredWhen: { fieldId, equals },
          },
        ],
      },
      story,
      names,
    )
      .fieldsFor(new Map([['field/area', { kind: 'ids', ids: ['web'] }]]))
      .find(({ name }) => name === 'Reason')?.required
  expect(required('web', 'area')).toBe(true)
  expect(required('api', 'area')).toBe(false)
  expect(required('draft', 'phase')).toBe(true)
  expect(required('done', 'phase')).toBe(false)
})

it('says what the project asks for and the form cannot take', () => {
  const lacks = (more: Partial<RecordCreateForm>, values = urgent(false)) => {
    const { missingFor, needsBusinessLine } = describeCreateForm(
      { ...noRoles, configRevision: 1, fields: [], ...more },
      story,
      names,
    )
    return [
      ...missingFor(values),
      ...(needsBusinessLine(values) &&
      more.businessLine?.defaultBusinessLineId === undefined
        ? ['line']
        : []),
    ]
  }
  expect(lacks({ fields: [parts({ required: true })] })).toEqual(['Parts'])
  const [, field] = form.fields
  const when = parts({ requiredWhen: { fieldId: 'urgent', equals: true } })
  const fields = field ? [field, when] : []
  expect(lacks({ fields })).toEqual([])
  expect(lacks({ fields }, urgent(true))).toEqual(['Parts'])
  // Nobody may write it here, but the project fills it in.
  const closed = { kind: 'text', readOnly: true, required: true } as const
  expect(lacks({ fields: [parts(closed)] })).toEqual(['Parts'])
  expect(lacks({ fields: [parts({ ...closed, defaultValue: 'a' })] })).toEqual(
    [],
  )
  expect(
    lacks({
      crossSpaceFields: [
        { name: 'Asset', required: true },
        { name: 'Shot', required: false },
      ],
    }),
  ).toEqual(['Asset'])
  const directory = { directoryRevision: 1, options: [] }
  expect(
    lacks({ businessLine: { ...directory, createMode: 'optional' } }),
  ).toEqual([])
  expect(
    lacks({ businessLine: { ...directory, createMode: 'required' } }),
  ).toEqual(['line'])
  expect(
    lacks({
      businessLine: {
        ...directory,
        createMode: 'required',
        defaultBusinessLineId: 'a',
      },
    }),
  ).toEqual([])
  const line = {
    ...directory,
    createMode: 'optional',
    requiredWhen: { fieldId: 'urgent', equals: true },
  } as const
  const asked = field ? { fields: [field], businessLine: line } : {}
  expect(lacks(asked)).toEqual([])
  expect(lacks(asked, urgent(true))).toEqual(['line'])
})

it('takes the value of a field that nobody can change from the project', () => {
  const { fieldsFor } = describeCreateForm(
    {
      ...noRoles,
      configRevision: 1,
      conditionValues: { urgent: true },
      fields: form.fields.map((field) =>
        field.id === 'urgent'
          ? { ...field, readOnly: true, defaultValue: true }
          : field,
      ),
    },
    story,
    names,
  )
  // What the person wrote for another type does not count.
  expect(
    fieldsFor(urgent(false)).find(({ name }) => name === 'Reason')?.required,
  ).toBe(true)
})

it('forgets an option that the field no longer has', () => {
  const [area] = describeCreateForm(form, story, names).fieldsFor(new Map())
  if (!area) throw Error('No field')
  const choice = (...ids: string[]) =>
    new Map<string, WorkItemValue>([[area.id, { kind: 'ids', ids }]])
  const changed = (ids: string[]) =>
    changedValues([area], choice('web'), choice(...ids)).get(area.id)
  expect(changed(['api'])).toEqual({ kind: 'ids', ids: ['api'] })
  expect(changed(['gone', 'api'])).toEqual({ kind: 'ids', ids: ['api'] })
  expect(changed(['gone'])).toBeUndefined()
})

it('sends only what differs from the suggestions', () => {
  const title = titleField('Title')
  expect(title.required).toBe(true)
  expect(
    toNewRecord(
      form,
      story,
      new Map<string, WorkItemValue | undefined>([
        [title.id, text('Plan the launch')],
        ['field/effort', undefined],
        ['field/urgent', { kind: 'flag', on: true }],
      ]),
    ),
  ).toEqual({
    typeId: 'story',
    configRevision: 7,
    title: 'Plan the launch',
    change: { values: { effort: null, urgent: true } },
  })
  const task = { ...story, id: 'task', isTask: true }
  const { fieldsFor } = describeCreateForm(
    { ...noRoles, configRevision: 1, fields: [] },
    task,
    names,
  )
  expect(fieldsFor(new Map()).map(({ name }) => name)).toEqual([
    'Assignee',
    'Schedule',
    'Estimate',
  ])
  // A task can have only one of its dates. Another range needs both.
  const start = {
    kind: 'dates',
    start: { year: 2027, month: 3, day: 5 },
  } as const
  expect(
    toNewRecord(form, task, new Map([['task/schedule', start]]))?.change,
  ).toEqual({ schedule: { startDate: '2027-03-05' } })
  expect(
    toNewRecord(form, story, new Map([['field/period', start]])),
  ).toBeUndefined()
})

it('starts a new item on the chosen day when its form allows it', () => {
  const day = { year: 2027, month: 3, day: 5 }
  const date = '2027-03-05'
  const scheduled = {
    ...story,
    overallSchedule: { dateRangeFieldId: 'period', estimateFieldId: 'effort' },
  }
  const period: Field = {
    id: 'period',
    name: 'Period',
    kind: 'date_range',
    readOnly: false,
  }
  function start(type: RecordType, fields: readonly Field[]) {
    const asked = { ...form, fields }
    const { startOn, fieldsFor, suggested } = describeCreateForm(
      asked,
      type,
      names,
    )
    const dates = startOn(day)
    if (!dates) return
    const edits = new Map([[dates.id, dates.value]])
    const changed = changedValues(fieldsFor(suggested), suggested, edits)
    return toNewRecord(asked, type, changed)?.change
  }
  expect(start({ ...story, id: 'task', isTask: true }, [])).toEqual({
    schedule: { startDate: date, dueDate: date },
  })
  const range = { startDate: date, endDate: date }
  expect(start(scheduled, [period])).toEqual({ values: { period: range } })
  // A day the project already suggests needs no edit.
  expect(start(scheduled, [{ ...period, defaultValue: range }])).toEqual({})
  expect(start(scheduled, [{ ...period, readOnly: true }])).toBeUndefined()
  expect(start(scheduled, [])).toBeUndefined()
  expect(start(story, [period])).toBeUndefined()
})

it('asks an administrator for the people of a role', () => {
  const people = {
    ...noRoles,
    configRevision: 1,
    fields: [],
    requiredRoleIds: ['tester', 'lead'],
    // The project finds the lead by itself.
    roleDefaultRules: [{ roleId: 'lead' }],
  }
  const roleDefinitions = [
    { id: 'tester', name: 'Tester', multiple: true },
    { id: 'lead', name: 'Lead' },
    { id: 'sponsor', name: 'Sponsor' },
  ]
  // Only some items have a sponsor, so nobody can choose one yet.
  const roleAppearancePolicies = { sponsor: { mode: 'manual' } } as const
  const admin: RecordCreateForm = {
    ...people,
    canAssignRoles: true,
    roleDefinitions,
    roleAppearancePolicies,
  }
  const { fieldsFor, lacksRole } = describeCreateForm(admin, story, names)
  expect(fieldsFor(new Map())).toMatchObject([
    { name: 'Tester', required: true, type: { multiple: true } },
    { name: 'Lead', required: false, type: { multiple: false } },
  ])
  expect(lacksRole).toBe(false)
  expect(
    toNewRecord(
      admin,
      story,
      new Map([['role/tester', { kind: 'ids', ids: ['maya'] } as const]]),
    )?.change,
  ).toEqual({ roleAssignments: { tester: ['maya'] } })
  // Somebody else can neither see nor fill it.
  const lacks = (more: Partial<RecordCreateForm>) =>
    describeCreateForm({ ...people, ...more }, story, names).lacksRole
  expect(lacks({})).toBe(true)
  expect(lacks({ requiredRoleIds: ['lead'] })).toBe(false)
  expect(lacks({ requiredRoleIds: ['sponsor'], roleAppearancePolicies })).toBe(
    false,
  )
})
