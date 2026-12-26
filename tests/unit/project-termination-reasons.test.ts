import { expect, it } from 'vitest'
import type {
  Definition,
  ItemType,
} from '../../domains/project-settings/src/api'
import {
  editReasons,
  reasonProblem,
} from '../../domains/project-settings/src/termination-reasons/edit'

const duplicate = { id: 'repeat', name: 'Duplicate' }
const retired = { id: 'retired', name: 'Out of scope', disabled: true }
const story: ItemType = {
  id: 'story',
  key: 'story',
  name: 'Story',
  workflowIds: [],
  fieldBindings: [],
  roleIds: [],
  terminationReasons: [duplicate, retired],
}
const task = { ...story, id: 'task', key: 'task', isTask: true }
const definition: Definition = {
  fields: [],
  types: [story, task],
  roles: [],
  relations: [],
  workflows: [],
  forms: [],
}

it('counts disabled reasons and checks trimmed names and distinct IDs', () => {
  const thirty = Array.from({ length: 30 }, (_, index) => ({
    id: String(index),
    name: '工'.repeat(120),
  }))
  expect(reasonProblem(thirty)).toBeUndefined()
  expect(reasonProblem([...thirty, retired])).toBe('count')
  expect(reasonProblem([{ ...retired, name: '   ' }])).toBe('name')
  expect(reasonProblem([{ ...duplicate, name: 'x'.repeat(121) }])).toBe('name')
  expect(reasonProblem([{ ...duplicate, name: ' x ' }])).toBeUndefined()
  const repeated = [duplicate, { ...retired, id: duplicate.id }]
  expect(reasonProblem(repeated)).toBe('duplicate')
  expect(editReasons(story, repeated)(definition)).toBeUndefined()
})

it('saves the order, IDs and enabled state in the latest definition', () => {
  const newer = {
    ...story,
    name: 'User story',
    sprint: { maxActive: 1 },
    terminationReasons: [duplicate, { ...retired, name: 'Outdated' }],
  }
  const latest = { ...definition, types: [newer, task] }
  const change = editReasons(story, [
    { ...retired, disabled: false },
    { ...duplicate, name: ' Repeated ', disabled: true },
    { id: 'new', name: 'Deferred' },
  ])
  expect(change(latest)).toEqual({
    ...definition,
    types: [
      {
        ...newer,
        terminationReasons: [
          { id: 'retired', name: 'Outdated', disabled: false },
          { id: 'repeat', name: 'Repeated', disabled: true },
          { id: 'new', name: 'Deferred' },
        ],
      },
      task,
    ],
  })
  expect(change({ ...definition, types: [task] })).toBeUndefined()
  expect(editReasons(story, [duplicate, retired])(latest)).toBe(latest)
})

it('allows the last reason to be removed and a first one to be added', () => {
  const { terminationReasons: _previous, ...empty } = story
  const cleared = editReasons(story, [])(definition)
  expect(cleared?.types).toEqual([empty, task])
  const added = editReasons(empty, [retired])({ ...definition, types: [empty] })
  expect(added?.types).toEqual([{ ...empty, terminationReasons: [retired] }])
})
