import { expect, it } from 'vitest'
import type {
  Definition,
  Form,
  ItemType,
  Workflow,
} from '../../domains/project-settings/src/api'
import {
  dropStepForm,
  formOf,
  putStepForm,
  stepFormsOf,
  valuesOf,
} from '../../domains/project-settings/src/step-forms/form'
import {
  freeSteps,
  stepsOf,
  stepsWith,
} from '../../domains/project-settings/src/step-forms/steps'
import { dropType } from '../../domains/project-settings/src/types/edit'

const type = (id: string, workflowIds: string[]): ItemType => ({
  id,
  key: id,
  name: id,
  fieldBindings: [{ fieldId: 'reason' }],
  roleIds: [],
  workflowIds,
})
const plain: Workflow = {
  id: 'plain',
  key: 'plain',
  name: 'Plain',
  initialStatusId: 'open',
  statuses: [
    { id: 'open', name: 'Open', category: 'todo' },
    { id: 'closed', name: 'Closed', category: 'done' },
  ],
  transitions: [
    { from: 'open', to: 'closed', roleIds: ['owner'] },
    { from: 'closed', to: 'open' },
  ],
}
const nodes: Workflow = {
  ...plain,
  id: 'nodes',
  transitions: [],
  nodeFlow: {
    startNodeId: 'start',
    inProgressStatusId: 'open',
    completedStatusId: 'closed',
    nodes: [
      { id: 'start', name: 'Start', completion: 'automatic' },
      { id: 'build', name: 'Build' },
      { id: 'shared', name: 'Shared', resourceId: 'team' },
    ],
    edges: [],
  },
}
const storyType = type('story', ['plain', 'nodes'])
const definition: Definition = {
  relations: [],
  fields: [{ id: 'reason', key: 'reason', name: 'Reason', kind: 'text' }],
  forms: [
    {
      id: 'page',
      key: 'page',
      name: 'Page',
      typeId: 'story',
      context: 'detail',
      fields: [],
    },
  ],
  roles: [],
  workflows: [plain, nodes],
  types: [storyType],
}
const [close = '', reopen = ''] = stepsOf(plain).map(({ id }) => id)
const [, build = ''] = stepsOf(nodes).map(({ id }) => id)

const form = formOf(
  {
    name: ' Why ',
    typeId: 'story',
    asked: [
      { id: 'reason', need: 'always' },
      { id: 'gone', need: 'optional' },
    ],
    stepIds: [],
  },
  undefined,
  storyType,
  () => 'why',
)
const give = (now: Definition, one: Form, ...steps: readonly string[]) => {
  const given = putStepForm(now, one, steps)
  if (!given) throw Error('missing')
  return given
}
const next = give(definition, form, close, build)

it('asks for a form at the steps that somebody chose', () => {
  expect(stepFormsOf(next)).toEqual([
    {
      id: 'why',
      key: 'form_why',
      name: 'Why',
      typeId: 'story',
      context: 'transition',
      // The type does not have the other field.
      fields: [{ fieldId: 'reason', required: true }],
    },
  ])
  expect(next.workflows.at(0)?.transitions).toEqual([
    { from: 'open', to: 'closed', roleIds: ['owner'], formId: 'why' },
    { from: 'closed', to: 'open' },
  ])
  expect(stepsWith(next, 'why').map(({ id }) => id)).toEqual([close, build])
  expect(valuesOf(next, stepFormsOf(next).at(0))).toEqual({
    name: 'Why',
    typeId: 'story',
    asked: [{ id: 'reason', need: 'always' }],
    stepIds: [close, build],
  })
})

it('offers the steps that have room for a form', () => {
  const free = (now: Definition, formId?: string) =>
    freeSteps(now, 'story', formId).map(({ id }) => id)
  // Nobody finishes the start, and others share the last one.
  expect(free(definition)).toEqual([close, reopen, build])
  expect(free(next)).toEqual([reopen])
  expect(free(next, 'why')).toEqual([close, reopen, build])
  // A form belongs to one type. The step that has it can still lose it.
  const shared = { ...next, types: [...next.types, type('bug', ['plain'])] }
  expect(free(shared)).toEqual([])
  expect(free(shared, 'why')).toEqual([close, build])
})

it('leaves the form that somebody else gave a step', () => {
  const other = give(next, { ...form, id: 'other' }, close)
  expect(stepsWith(other, 'why')).toHaveLength(2)
  expect(stepsWith(other, 'other')).toEqual([])
})

it('takes a form away from its steps', () => {
  const fewer = give(next, form, build)
  expect(stepsWith(fewer, 'why').map(({ id }) => id)).toEqual([build])
  expect(dropStepForm(next, 'why')).toEqual(definition)
  // The forms of a type go with it, so no step asks for them.
  expect(dropType(next, 'story')).toEqual({
    ...definition,
    types: [],
    forms: [],
  })
})
