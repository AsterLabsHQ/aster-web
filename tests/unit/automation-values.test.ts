import { expect, it } from 'vitest'
import type { Field } from '../../domains/project-settings/src/api'
import {
  canEditValues,
  writableFields,
  writeValues,
} from '../../domains/project-settings/src/automation/field-values'
import type {
  Condition,
  Context,
} from '../../domains/project-settings/src/automation/port'
import {
  canEditConditions,
  writeConditions,
} from '../../domains/project-settings/src/automation/predicates'

function field(id: string, kind: Field['kind']): Field {
  return { id, key: id, name: id, kind }
}
const fields: readonly Field[] = [
  field('notes', 'rich_text'),
  field('estimate', 'number'),
  field('done', 'boolean'),
  field('due', 'date'),
  field('range', 'date_range'),
  field('link', 'url'),
  field('tags', 'tags'),
  field('owner', 'member'),
  field('reviewers', 'multi_member'),
  field('files', 'attachment'),
  field('rows', 'compound'),
  field('total', 'formula'),
  field('private', 'text'),
  field('limited', 'text'),
  field('status', 'text'),
  {
    ...field('size', 'select'),
    options: [
      { id: 'group', label: 'Group' },
      { id: 'small', label: 'Small', parentId: 'group' },
      { id: 'retired', label: 'Retired', disabled: true },
    ],
  },
]
const context: Context = {
  definition: {
    channels: [],
    fields,
    types: [
      {
        id: 'bug',
        key: 'bug',
        name: 'Bug',
        workflowIds: ['flow'],
        roleIds: [],
        fieldBindings: fields.map(({ id }) => ({
          fieldId: id,
          ...(id === 'done' && { required: true }),
          ...(id === 'private' && { readGroupIds: ['admins'] }),
          ...(id === 'limited' && { writeRoleIds: ['reviewer'] }),
        })),
      },
    ],
    workflows: [
      {
        id: 'flow',
        key: 'flow',
        name: 'Workflow',
        initialStatusId: 'open',
        statuses: [{ id: 'open', name: 'Open', category: 'todo' }],
        transitions: [],
      },
    ],
    forms: [],
    roles: [],
    relations: [],
  },
  trigger: { eventType: 'work_item.created', typeId: 'bug' },
  executor: undefined,
  members: [{ id: 'alex', kind: 'human', name: 'Alex', disabled: false }],
}

it('edits only writable fields and distinguishes clearing from unfinished or omitted values', () => {
  expect(writableFields(context, 'bug').map(({ field }) => field.id)).toEqual([
    'notes',
    'estimate',
    'done',
    'due',
    'range',
    'link',
    'tags',
    'status',
    'size',
  ])
  const values = {
    estimate: 0,
    done: false,
    size: 'small',
    notes: '# Notes',
    due: null,
    tags: ['Review'],
    range: { startDate: '2024-02-29', endDate: '2024-03-01' },
  }
  expect(canEditValues(context, 'bug', values)).toBe(true)
  expect(
    writeValues(context, 'bug', { ...values, estimate: '0.00' }),
  ).toStrictEqual(values)
  expect(writeValues(context, 'bug', { estimate: '2.50' })).toStrictEqual({
    estimate: 2.5,
  })
  expect(writeValues(context, 'bug', undefined)).toStrictEqual({})
  for (const change of [
    { estimate: '9007199254740993' },
    { estimate: undefined },
    { done: null },
    { size: 'group' },
    { size: 'retired' },
    { owner: 'alex' },
    { private: 'secret' },
    { limited: 'text' },
    { due: '2023-02-29' },
    { range: { ...values.range, other: 'no' } },
    { rows: [{ item: 'A' }] },
    { missing: null },
  ]) {
    const next = { ...values, ...change }
    expect(canEditValues(context, 'bug', next)).toBe(false)
    expect(writeValues(context, 'bug', next)).toBeUndefined()
  }
  expect(canEditValues(context, 'bug', { estimate: '2.50' })).toBe(false)
})

it('keeps field and property conditions distinct and round trips each comparison', () => {
  const conditions: readonly Condition[] = [
    { fieldId: 'status', equals: 'not a status ID' },
    { property: 'status', operator: 'any_of', value: ['open'] },
    { property: 'type', operator: 'eq', equals: 'bug' },
    { fieldId: 'estimate', operator: 'gt', value: 1.5 },
    { property: 'due_date', operator: 'lt', value: '2025-08-31' },
    { fieldId: 'done', operator: 'ne', value: false },
    { fieldId: 'link', operator: 'contains', value: 'example' },
    { fieldId: 'size', operator: 'none_of', value: ['group', 'retired'] },
    { property: 'assignee', operator: 'any_of', value: ['alex'] },
    { fieldId: 'owner', equals: 'alex' },
    { fieldId: 'reviewers', operator: 'none_of', value: ['alex'] },
    { fieldId: 'files', operator: 'is_empty' },
    { fieldId: 'rows', operator: 'is_set' },
    { fieldId: 'limited', operator: 'is_set' },
    { fieldId: 'tags', operator: 'any_of', value: ['two words', 'X,Y'] },
  ]
  expect(canEditConditions(context, conditions)).toBe(true)
  expect(writeConditions(context, conditions)).toStrictEqual(conditions)
  expect(
    writeConditions(context, [
      { fieldId: 'estimate', operator: 'eq', value: '0.00' },
      { fieldId: 'done', value: false },
    ]),
  ).toStrictEqual([
    { fieldId: 'estimate', operator: 'eq', equals: 0 },
    { fieldId: 'done', value: false },
  ])
})

it('rejects a partial comparison and keeps a condition it cannot read out of the editor', () => {
  const valid = { fieldId: 'estimate', equals: 5 }
  const unknown = { ...valid, unknownSelector: true }
  const invalid: readonly Condition[] = [
    {},
    unknown,
    { property: 'assignee', equals: 'alex' },
    { property: 'due_date', operator: 'is_empty', value: '2025-08-31' },
    { property: 'type', operator: 'none_of', value: [] },
    { fieldId: 'size', operator: 'any_of', value: ['small', 'small'] },
    { fieldId: 'estimate', operator: 'gt', value: '1.' },
    { fieldId: 'done', operator: 'is_set', equals: false },
    { fieldId: 'total', operator: 'is_empty' },
    { fieldId: 'private', operator: 'is_empty' },
    { fieldId: 'retired', operator: 'is_set' },
    { fieldId: 'owner', equals: 'gone' },
    { fieldId: 'notes', operator: 'contains', value: 'x'.repeat(1001) },
    { fieldId: 'status', property: 'status', equals: 'open' },
    { fieldId: 'link', operator: 'contains', value: '' },
    {
      fieldId: 'tags',
      operator: 'any_of',
      value: Array.from({ length: 21 }, (_, i) => String(i)),
    },
  ]
  for (const one of invalid) {
    const conditions = [valid, one]
    expect(canEditConditions(context, conditions)).toBe(false)
    expect(writeConditions(context, conditions)).toBeUndefined()
  }
  expect(unknown).toStrictEqual({ ...valid, unknownSelector: true })
  expect(
    canEditConditions(context, [{ fieldId: 'estimate', equals: '5' }]),
  ).toBe(false)
  const atLimit = Array.from({ length: 20 }, () => valid)
  expect(writeConditions(context, atLimit)).toStrictEqual(atLimit)
  expect(writeConditions(context, [...atLimit, valid])).toBeUndefined()
})
