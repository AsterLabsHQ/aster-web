import { expect, it } from 'vitest'
import type { Definition, Field } from '../../domains/project-settings/src/api'
import {
  changesOf,
  isChanged,
  same,
} from '../../domains/project-settings/src/changes'
import { usersOf } from '../../domains/project-settings/src/bindings'
import {
  dropField,
  putField,
} from '../../domains/project-settings/src/fields/edit'
import {
  dropType,
  putType,
} from '../../domains/project-settings/src/types/edit'
import {
  typeOf,
  valuesOf as valuesOfType,
} from '../../domains/project-settings/src/types/form'
import {
  fieldOf,
  problemsOf,
  valuesOf,
} from '../../domains/project-settings/src/fields/form'

const field = (id: string, more: Partial<Field> = {}): Field => ({
  id,
  key: id,
  name: id,
  kind: 'text',
  ...more,
})
// Parts that these pages do not know have to stay, such as these.
const required = { required: true }
const related = { relatedViews: ['parts'] }
const plain = { key: 'type', roleIds: [], workflowIds: [] }
const goal = field('goal')
const size = field('size', { kind: 'number' })
const definition: Definition = {
  relations: [],
  roles: [],
  workflows: [],
  fields: [goal, size],
  types: [
    {
      id: 'story',
      ...plain,
      name: 'Story',
      fieldBindings: [{ fieldId: 'goal', ...required }, { fieldId: 'size' }],
    },
    {
      id: 'task',
      ...plain,
      name: 'Task',
      fieldBindings: [{ fieldId: 'goal' }],
    },
  ],
  forms: [
    {
      id: 'story-page',
      key: 'story-page',
      name: 'Story',
      typeId: 'story',
      context: 'detail',
      fields: [{ fieldId: 'goal' }, { fieldId: 'size' }],
      detailLayout: {
        tabs: [
          { id: 'links', name: 'Links', groups: [], ...related },
          {
            id: 'plan',
            name: 'Plan',
            groups: [
              { id: 'why', name: 'Why', fieldIds: ['goal'] },
              { id: 'cost', name: 'Cost', fieldIds: ['size'] },
            ],
          },
        ],
      },
    },
    {
      id: 'story-new',
      key: 'story-new',
      name: 'Story',
      typeId: 'story',
      context: 'create',
      fields: [{ fieldId: 'goal' }],
    },
    // Somebody left the goal out of this page on purpose.
    {
      id: 'task-page',
      key: 'task-page',
      name: 'Task',
      typeId: 'task',
      context: 'detail',
      fields: [],
    },
  ],
}
const ids = (items: readonly { id: string }[]) => items.map(({ id }) => id)
const shownIn = ({ forms }: Definition, id: string) =>
  forms.find((form) => form.id === id)?.fields.map(({ fieldId }) => fieldId)
const groupsIn = ({ forms }: Definition, id: string) =>
  forms
    .find((form) => form.id === id)
    ?.detailLayout?.tabs.map(({ groups }) =>
      groups.map(({ name, fieldIds }) => [name, ...fieldIds]),
    )
let made = 0
const newId = () =>
  '00000000-0000-4000-8000-' + String(++made).padStart(12, '0')

it('compares what stands in two versions, not how it is written', () => {
  expect(same({ a: 1, b: [{ c: 2 }] }, { b: [{ c: 2 }], a: 1 })).toBe(true)
  expect(same({ a: 1, b: undefined }, { a: 1 })).toBe(true)
  expect(same([1, 2], [2, 1])).toBe(false)
  expect(same([], {})).toBe(false)
  expect(same(null, {})).toBe(false)
  expect(isChanged(definition, structuredClone(definition))).toBe(false)
  const later = { ...definition, revision: 4 }
  expect(isChanged(definition, later)).toBe(false)
  expect(isChanged(definition, { ...definition, forms: [] })).toBe(true)
})

it('names what happened to each field', () => {
  const after = [field('goal', { name: 'Purpose' }), field('risk')]
  expect([...changesOf(definition.fields, after)]).toEqual([
    ['goal', 'updated'],
    ['risk', 'added'],
    ['size', 'removed'],
  ])
})

it('shows a new field on the pages of its types', () => {
  const next = putField(definition, field('risk'), new Set(['story', 'task']))
  expect(ids(next.fields)).toEqual(['goal', 'size', 'risk'])
  expect(ids(usersOf(next, 'risk'))).toEqual(['story', 'task'])
  expect(shownIn(next, 'story-page')).toEqual(['goal', 'size', 'risk'])
  expect(groupsIn(next, 'story-page')).toEqual([
    [],
    [
      ['Why', 'goal'],
      ['Cost', 'size', 'risk'],
    ],
  ])
  expect(shownIn(next, 'task-page')).toEqual(['risk'])
  // A form for a new item asks only for what somebody chose there.
  expect(shownIn(next, 'story-new')).toEqual(['goal'])
})

it('changes a field and leaves everything else alone', () => {
  const next = putField(
    definition,
    field('goal', { name: 'Purpose' }),
    new Set(['story', 'task']),
  )
  expect(next).toEqual({
    ...definition,
    fields: [field('goal', { name: 'Purpose' }), size],
  })
})

it('takes a field out of the types that no longer use it', () => {
  const next = putField(definition, goal, new Set(['task']))
  expect(ids(usersOf(next, 'goal'))).toEqual(['task'])
  expect(shownIn(next, 'story-page')).toEqual(['size'])
  expect(shownIn(next, 'story-new')).toEqual([])
  expect(groupsIn(next, 'story-page')).toEqual([[], [['Cost', 'size']]])
})

it('leaves no empty part of a form behind', () => {
  const none = dropField(dropField(definition, 'goal'), 'size')
  expect(none.fields).toEqual([])
  expect(none.types.flatMap(({ fieldBindings }) => fieldBindings)).toEqual([])
  // The tab with the related items stays, and takes the next field.
  expect(groupsIn(none, 'story-page')).toEqual([[]])
  const next = putField(none, field('risk'), new Set(['story']))
  expect(groupsIn(next, 'story-page')).toEqual([[['Links', 'risk']]])
})

it('makes a field from what a person enters', () => {
  const values = {
    ...valuesOf(definition, undefined, newId),
    name: ' Risk ',
    kind: 'select' as const,
    options: [
      { id: 'low', label: ' Low ' },
      { id: 'empty', label: ' ' },
    ],
  }
  expect(values.typeIds).toEqual([])
  const next = fieldOf(values, undefined, newId)
  expect(next).toEqual({
    id: next.id,
    key: 'field_' + next.id.slice(-8),
    name: 'Risk',
    kind: 'select',
    options: [{ id: 'low', label: 'Low' }],
  })
})

it('keeps what the form does not show when a field changes', () => {
  const before = { ...field('goal', { helpText: 'Why?' }), unit: 'days' }
  const values = valuesOf(definition, before, newId)
  expect(values.typeIds).toEqual(['story', 'task'])
  expect(fieldOf({ ...values, helpText: ' ' }, before, newId)).toEqual({
    ...field('goal'),
    unit: 'days',
  })
})

it('says what is missing in a field', () => {
  const values = valuesOf(definition, undefined, newId)
  expect([...problemsOf(values)]).toEqual([])
  const choice = { ...values, name: 'Risk', kind: 'select' as const }
  expect([...problemsOf(choice)]).toEqual(['options'])
  const long = 'x'.repeat(121)
  expect([
    ...problemsOf({
      ...choice,
      helpText: 'x'.repeat(501),
      options: [{ id: 'low', label: long }],
    }),
  ]).toEqual(['help', 'optionLong'])
})

it('makes a type with fields that others use as well', () => {
  const next = putType(
    definition,
    typeOf(
      {
        name: ' Bug ',
        kind: 'item',
        offered: true,
        fieldIds: [],
        workflowId: '',
      },
      undefined,
      () => '0198-aaaabbbb',
    ),
    new Set(['size']),
  )
  expect(next.types.at(-1)).toEqual({
    id: '0198-aaaabbbb',
    key: 'type_aaaabbbb',
    name: 'Bug',
    fieldBindings: [{ fieldId: 'size' }],
    roleIds: [],
    workflowIds: [],
  })
  expect(next.types.slice(0, -1)).toEqual(definition.types)
  expect(next.forms).toEqual(definition.forms)
})

it('changes a type and keeps what the form does not know', () => {
  const [story] = definition.types
  if (!story) throw new Error('no type')
  const values = valuesOfType(definition, story)
  expect(values).toEqual({
    name: 'Story',
    kind: 'item',
    offered: true,
    fieldIds: ['goal', 'size'],
    workflowId: '',
  })
  const same = typeOf(values, story, () => '')
  expect(putType(definition, same, new Set(values.fieldIds))).toEqual(
    definition,
  )
  const next = putType(
    definition,
    typeOf({ ...values, offered: false }, story, () => ''),
    new Set(['goal']),
  )
  expect(next.types[0]).toEqual({
    ...story,
    disabled: true,
    fieldBindings: [{ fieldId: 'goal', ...required }],
  })
  // The page of its items shows only what they have.
  expect(next.forms.find(({ typeId }) => typeId === 'story')?.fields).toEqual([
    { fieldId: 'goal' },
  ])
})

it('removes a type with its forms and keeps the fields', () => {
  const next = dropType(definition, 'story')
  expect(next.types.map(({ id }) => id)).toEqual(['task'])
  expect(next.forms.some(({ typeId }) => typeId === 'story')).toBe(false)
  expect(next.fields).toEqual(definition.fields)
})

it('chooses the workflow of new items', () => {
  const [story] = definition.types
  if (!story) throw new Error('no type')
  const two = { ...story, workflowIds: ['a', 'b'], defaultWorkflowId: 'a' }
  const now = { ...definition, types: [two] }
  const next = typeOf(
    { ...valuesOfType(now, two), workflowId: 'b' },
    two,
    () => '',
  )
  const fields = new Set(['goal', 'size'])
  expect(putType(now, next, fields).types).toEqual([
    { ...two, defaultWorkflowId: 'b' },
  ])
  // Somebody else took it away in the meantime.
  const fewer = { ...two, workflowIds: ['a'], roleIds: ['owner'] }
  expect(putType({ ...now, types: [fewer] }, next, fields).types).toEqual([
    fewer,
  ])
})
