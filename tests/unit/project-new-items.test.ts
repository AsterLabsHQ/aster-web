import { expect, it } from 'vitest'
import type {
  Definition,
  Field,
  Form,
  ItemType,
} from '../../domains/project-settings/src/api'
import { remainingFields } from '../../domains/project-settings/src/choices'
import {
  answersOf,
  askable,
  askedOf,
  askedProblem,
  deciders,
  fieldOf,
  hasNeedChoice,
  type Asked,
} from '../../domains/project-settings/src/forms/asked'
import {
  formIn,
  newItemSlot,
  putForm,
} from '../../domains/project-settings/src/forms/edit'
import {
  formOf,
  valuesOf,
  type NewItemValues,
} from '../../domains/project-settings/src/new-items/form'

const field = (id: string, kind: Field['kind']): Field => ({
  id,
  key: id,
  name: id,
  kind,
})
const size = {
  ...field('size', 'select'),
  options: [
    { id: 'small', label: 'Small' },
    { id: 'large', label: 'Large' },
  ],
}
const story: ItemType = {
  id: 'story',
  key: 'story',
  name: 'Story',
  fieldBindings: [
    { fieldId: 'goal', required: true },
    { fieldId: 'urgent' },
    { fieldId: 'size' },
    { fieldId: 'secret', readRoleIds: ['owner'] },
    { fieldId: 'sum' },
  ],
  roleIds: ['owner'],
  workflowIds: [],
  createFormId: 'story-new',
}
const bug: ItemType = {
  id: 'bug',
  key: 'bug',
  name: 'Bug',
  fieldBindings: [{ fieldId: 'goal' }],
  roleIds: [],
  workflowIds: [],
}
// The app does not know the hint of a form, so it has to survive.
const storyForm = {
  id: 'story-new',
  key: 'story_new',
  name: 'Quick story',
  typeId: 'story',
  context: 'create',
  fields: [
    { fieldId: 'goal', required: true },
    { fieldId: 'urgent' },
    {
      fieldId: 'size',
      requiredWhen: { fieldId: 'urgent', equals: true },
    },
  ],
  requiredRoleIds: ['owner'],
  hint: 'Keep it short',
} satisfies Form & { hint: string }
const definition: Definition = {
  relations: [],
  fields: [
    field('goal', 'text'),
    field('urgent', 'boolean'),
    size,
    field('secret', 'boolean'),
    field('sum', 'formula'),
  ],
  workflows: [],
  roles: [{ id: 'owner', key: 'owner', name: 'Owner' }],
  types: [story, bug],
  forms: [storyForm],
}
const newId = () => '0000-abcdefgh'
const put = (values: NewItemValues, type: ItemType) =>
  putForm(
    definition,
    type.id,
    newItemSlot,
    formOf(values, definition, type, newId),
  )

it('changes nothing when somebody only opens and saves the form', () => {
  for (const type of definition.types)
    expect(put(valuesOf(definition, type), type)).toEqual(definition)
})

it('starts a form with every field that a person can fill in', () => {
  expect(askable(definition, story).map(({ id }) => id)).toEqual([
    'goal',
    'urgent',
    'size',
    'secret',
  ])
  const values = valuesOf(definition, bug)
  expect(values).toEqual({
    own: false,
    asked: [{ id: 'goal', need: 'optional' }],
    roleIds: [],
  })
  const next = put({ ...values, own: true }, bug)
  expect(next.types).toEqual([story, { ...bug, createFormId: newId() }])
  expect(next.forms).toEqual([
    storyForm,
    {
      id: '0000-abcdefgh',
      key: 'form_abcdefgh',
      name: 'Bug',
      typeId: 'bug',
      context: 'create',
      fields: [{ fieldId: 'goal' }],
    },
  ])
})

it('leaves only missing fields to add and skips controls that cannot take focus', () => {
  const fields = [size, field('sum', 'formula'), field('goal', 'text')]
  const asked = [{ id: 'sum' }, { id: 'goal' }]
  expect(remainingFields(fields, asked).map(({ id }) => id)).toEqual(['size'])
  expect(remainingFields(fields, [...asked, size])).toEqual([])
  expect(hasNeedChoice(story, size, 'size')).toBe(true)
  expect(hasNeedChoice(story, fields[1], 'sum')).toBe(false)
  expect(hasNeedChoice(story, fields[2], 'goal')).toBe(false)
  expect(hasNeedChoice(story, undefined, 'gone')).toBe(false)
})

it('shows every field again without a form', () => {
  const next = put({ ...valuesOf(definition, story), own: false }, story)
  expect(next.forms).toEqual([])
  expect(next.types[0]).not.toHaveProperty('createFormId')
})

it('leaves out what the type lost since the dialog opened', () => {
  const now: Definition = {
    ...definition,
    types: [{ ...story, fieldBindings: [{ fieldId: 'goal' }], roleIds: [] }],
  }
  const form = formOf(valuesOf(definition, story), definition, story, newId)
  const next = putForm(now, 'story', newItemSlot, form)
  const [type] = next.types
  const saved = type && formIn(next, type, newItemSlot)
  expect(saved?.fields).toEqual([{ fieldId: 'goal', required: true }])
  expect(saved).not.toHaveProperty('requiredRoleIds')
  // The type itself can be gone too.
  const none = { ...definition, types: [] }
  expect(putForm(none, 'story', newItemSlot, form)).toBe(none)
})

it('offers only fields that everybody sees and that have fixed answers', () => {
  const asked = askable(definition, story).map(({ id }) => ({
    id,
    need: 'optional' as const,
  }))
  const ids = (fieldId: string, among = asked) =>
    deciders(definition.fields, story, among, fieldId).map(({ id }) => id)
  expect(ids('goal')).toEqual(['urgent', 'size'])
  expect(ids('urgent')).toEqual(['size'])
  // Whoever fills in the form has to see it there.
  expect(
    ids(
      'goal',
      asked.filter(({ id }) => id !== 'urgent'),
    ),
  ).toEqual(['size'])
  expect(answersOf(size, { yes: 'Yes', no: 'No' })).toEqual([
    { equals: 'small', label: 'Small' },
    { equals: 'large', label: 'Large' },
  ])
})

it('finds a condition that nobody can meet any more', () => {
  const values = valuesOf(definition, story)
  const broken = (asked: readonly Asked[]) =>
    askedProblem(definition.fields, story, asked)?.asked.id
  expect(broken(values.asked)).toBeUndefined()
  const rest = values.asked.filter(({ id }) => id !== 'urgent')
  expect(broken(rest)).toBe('size')
  const gone = { fieldId: 'size', equals: 'huge' }
  expect(
    broken([
      { id: 'size', need: 'optional' },
      { id: 'urgent', need: 'condition', condition: gone },
      // Every item needs this one, whatever the condition says.
      { id: 'goal', need: 'condition', condition: gone },
    ]),
  ).toBe('urgent')
})

it('lets one field show or close another one, but not in a circle', () => {
  const urgent = { fieldId: 'urgent', equals: true } as const
  const large = { fieldId: 'size', equals: 'large' } as const
  // What the app does not know about a field survives.
  const row = { fieldId: 'goal', visibleWhen: urgent, hint: 'why' }
  const goal = askedOf(row, bug)
  expect(goal.rules).toEqual(new Map([['visibleWhen', urgent]]))
  const form = { ...storyForm, fields: [row] }
  expect(fieldOf(goal, form, bug)).toEqual(row)
  const { rules: _rules, ...plain } = goal
  expect(fieldOf(plain, form, bug)).toEqual({ fieldId: 'goal', hint: 'why' })
  const asked = (fieldId: string, more: Partial<Form['fields'][number]>) =>
    askedOf({ fieldId, ...more }, story)
  const problem = (...all: readonly Asked[]) => {
    const found = askedProblem(definition.fields, story, all)
    return found && [found.kind, found.asked.id]
  }
  const size = asked('size', { readOnlyWhen: urgent })
  expect(problem(size, asked('urgent', {}))).toBeUndefined()
  expect(problem(size)).toEqual(['rule', 'size'])
  const shown = asked('goal', { visibleWhen: large })
  const round = asked('urgent', { visibleWhen: large })
  // The goal only hangs on the circle.
  expect(problem(shown, size, round)).toEqual(['circle', 'size'])
})
