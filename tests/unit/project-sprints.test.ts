import { expect, it } from 'vitest'
import type {
  Definition,
  ItemType,
  Relation,
} from '../../domains/project-settings/src/api'
import { dropType } from '../../domains/project-settings/src/types/edit'
import { typeOf, valuesOf } from '../../domains/project-settings/src/types/form'
import {
  hasNodes,
  plannedType,
  sprintChoices,
  sprintOf,
} from '../../domains/project-settings/src/types/sprint'

const type = (id: string, more: Partial<ItemType> = {}): ItemType => ({
  id,
  key: id,
  name: id,
  roleIds: [],
  workflowIds: [],
  fieldBindings: [],
  ...more,
})
const relation = (
  id: string,
  sourceTypeId: string,
  targetTypeId: string,
  more: Partial<Relation> = {},
): Relation => ({
  id,
  name: id,
  reverseName: id,
  sourceTypeId,
  targetTypeId,
  ...more,
})
const definition: Definition = {
  fields: [],
  forms: [],
  roles: [],
  workflows: [],
  types: [type('sprint'), type('story'), type('bug'), type('release')],
  relations: [
    relation('stories', 'sprint', 'story', { targetMax: 1 }),
    relation('bugs', 'bug', 'sprint', { sourceMax: 1 }),
    relation('again', 'story', 'sprint', { sourceMax: 1 }),
    relation('many', 'sprint', 'release'),
    relation('few', 'sprint', 'release', { sourceMax: 1 }),
    relation('itself', 'sprint', 'sprint', { sourceMax: 1, targetMax: 1 }),
    relation('other', 'story', 'release', { sourceMax: 1 }),
  ],
}
const withSprint = (id: string, itemRelationIds: string[]): Definition => ({
  ...definition,
  types: definition.types.map((one) =>
    one.id === id ? { ...one, sprint: { itemRelationIds } } : one,
  ),
})
const ids = (whole: Definition, typeId: string, chosen: string[] = []) =>
  sprintChoices(whole, typeId, chosen).map(({ id }) => id)

it('plans a type only through a relation that gives each item one sprint', () => {
  expect(definition.relations.map((one) => plannedType(one, 'sprint'))).toEqual(
    ['story', 'bug', 'story', undefined, undefined, undefined, undefined],
  )
})

it('offers each type through one relation, in this type and in all others', () => {
  expect(ids(definition, 'sprint')).toEqual(['stories', 'bugs', 'again'])
  expect(sprintChoices(definition, 'sprint', [])[0]?.name).toBe(
    'stories · story',
  )
  expect(ids(definition, 'sprint', ['stories'])).toEqual(['stories', 'bugs'])
  // The sprints of a release plan the stories already.
  expect(ids(withSprint('release', ['other']), 'sprint')).toEqual(['bugs'])
  // What is chosen stays, so nothing goes in silence.
  expect(ids(withSprint('release', ['other']), 'sprint', ['stories'])).toEqual([
    'stories',
    'bugs',
  ])
  // What the server has does not hold back what the person changes in the form.
  expect(ids(withSprint('sprint', ['stories']), 'sprint', ['again'])).toEqual([
    'bugs',
    'again',
  ])
  expect(sprintChoices(definition, undefined, [])).toEqual([])
})

it('knows a workflow with nodes, and the sprints that need a relation', () => {
  const status = { id: 'plain', key: 'plain', name: 'Plain' }
  const flow = {
    nodes: [],
    edges: [],
    startNodeId: 'first',
    inProgressStatusId: 'open',
    completedStatusId: 'done',
  }
  const workflows = [
    { ...status, initialStatusId: 'open', statuses: [], transitions: [] },
    {
      ...status,
      id: 'nodes',
      initialStatusId: 'open',
      statuses: [],
      transitions: [],
      nodeFlow: flow,
    },
  ]
  expect(hasNodes({ workflows }, { workflowIds: ['plain'] })).toBe(false)
  expect(hasNodes({ workflows }, { workflowIds: ['plain', 'nodes'] })).toBe(
    true,
  )
  const whole = withSprint('sprint', ['stories'])
  expect(sprintOf(whole, 'stories')?.id).toBe('sprint')
  expect(sprintOf(whole, 'bugs')).toBeUndefined()
})

it('keeps the setting of a type that nobody changed, and takes it from a task', () => {
  const [before] = withSprint('sprint', ['stories', 'bugs']).types
  if (!before) throw new Error('No type')
  const values = valuesOf(definition, before)
  const made = (change: object) =>
    typeOf({ ...values, ...change }, before, () => 'new')
  expect(made({})).toEqual(before)
  expect(made({ sprintRelationIds: ['bugs'] }).sprint).toEqual({
    itemRelationIds: ['bugs'],
  })
  expect(made({ sprint: false })).not.toHaveProperty('sprint')
  expect(made({ kind: 'task' })).not.toHaveProperty('sprint')
})

it('takes the relations of a removed type out of the sprints', () => {
  const whole = withSprint('sprint', ['stories', 'bugs'])
  const once = dropType(whole, 'story')
  expect(once.types[0]?.sprint).toEqual({ itemRelationIds: ['bugs'] })
  expect(dropType(once, 'bug').types[0]).toEqual(type('sprint'))
})
