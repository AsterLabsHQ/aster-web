import { expect, it } from 'vitest'
import type {
  Definition,
  Status,
  Workflow,
} from '../../domains/project-settings/src/api'
import {
  dropWorkflow,
  putWorkflow,
  typesWith,
} from '../../domains/project-settings/src/workflows/edit'
import {
  problemsOf,
  valuesOf,
  withFree,
  withStatuses,
  workflowOf,
} from '../../domains/project-settings/src/workflows/form'
import {
  leadTo,
  targetsOf,
  unreachable,
} from '../../domains/project-settings/src/workflows/moves'

const status = (id: string, category: Status['category']): Status => ({
  id,
  name: id,
  category,
})
const open = status('open', 'todo')
const doing = status('doing', 'in_progress')
const closed: Status = { ...status('closed', 'done'), archiveOnEnter: true }
// The app does not know this part of a move, but it has to stay.
const guarded = { from: 'doing', to: 'closed', roleIds: ['lead'] }
const strict: Workflow = {
  id: 'strict',
  key: 'strict',
  name: 'Strict',
  initialStatusId: 'open',
  statuses: [open, doing, closed],
  transitions: [{ from: 'open', to: 'doing' }, guarded],
}
const type = (id: string, workflowIds: string[], first?: string) => ({
  id,
  key: id,
  name: id,
  fieldBindings: [],
  roleIds: [],
  workflowIds,
  ...(first !== undefined && { defaultWorkflowId: first }),
})
const definition: Definition = {
  relations: [],
  fields: [],
  forms: [],
  roles: [],
  workflows: [strict],
  types: [
    type('story', ['strict', 'quick'], 'strict'),
    type('bug', ['strict'], 'strict'),
    type('task', []),
  ],
}
const ids = { newId: () => 'new' }
const values = valuesOf(definition, strict, [])

it('changes nothing when somebody only opens and saves a workflow', () => {
  expect(values).toMatchObject({ free: false, typeIds: ['story', 'bug'] })
  expect(workflowOf(values, strict, ids.newId, 'Start')).toEqual(strict)
  const nodes: Workflow = {
    ...strict,
    transitions: [],
    nodeFlow: {
      startNodeId: 'plan',
      inProgressStatusId: 'doing',
      completedStatusId: 'closed',
      nodes: [{ id: 'plan', name: 'Plan' }],
      edges: [],
    },
  }
  const renamed = { ...valuesOf(definition, nodes, []), name: ' Nodes ' }
  expect(workflowOf(renamed, nodes, ids.newId, 'Start')).toEqual({
    ...nodes,
    name: 'Nodes',
  })
})

it('starts a workflow with free moves and gives it to types', () => {
  const fresh = valuesOf(definition, undefined, [open, closed])
  const made = workflowOf(
    { ...fresh, name: 'Quick' },
    undefined,
    ids.newId,
    'Start',
  )
  expect(made).toMatchObject({
    id: 'new',
    initialStatusId: 'open',
    transitions: [
      { from: 'open', to: 'closed' },
      { from: 'closed', to: 'open' },
    ],
  })
  const next = putWorkflow(definition, made, new Set(['story', 'task']))
  expect(typesWith(next, 'new').map(({ id }) => id)).toEqual(['story', 'task'])
  // Whoever had one keeps it for new items.
  expect(next.types.map((one) => one.defaultWorkflowId)).toEqual([
    'strict',
    'strict',
    'new',
  ])
})

it('takes a workflow away from its types', () => {
  const { workflows, types } = dropWorkflow(definition, 'strict')
  expect(workflows).toEqual([])
  expect(types).toEqual([
    type('story', ['quick'], 'quick'),
    type('bug', []),
    type('task', []),
  ])
})

it('keeps what a move asks for while others change', () => {
  const all = withFree({ ...values, free: true }, false)
  expect(all.moves).toHaveLength(6)
  expect(all.moves).toContain(guarded)
  const fewer = leadTo(all.moves, 'doing', ['closed'])
  expect(targetsOf(fewer, 'doing')).toEqual(['closed'])
  expect(fewer).toContain(guarded)
})

it('drops what belongs to a status that goes', () => {
  const next = withStatuses(values, [doing, closed])
  expect(next.initialId).toBe('doing')
  expect(next.moves).toEqual([guarded])
  // An item neither starts in the archive nor goes there before it is done.
  const swapped = workflowOf(
    { ...next, initialId: 'closed' },
    strict,
    ids.newId,
    'Start',
  )
  expect(swapped.statuses).toEqual([doing, status('closed', 'done')])
})

it('says what the server would refuse', () => {
  expect(problemsOf(values)).toEqual(new Set())
  const added = withStatuses(values, [...values.statuses, status('', 'todo')])
  expect(problemsOf(added)).toEqual(new Set(['status', 'unreachable']))
  expect(
    unreachable(added.statuses, added.moves, 'open').map(({ id }) => id),
  ).toEqual([''])
  const many = Array.from({ length: 24 }, (_, i) =>
    status('s' + String(i), 'todo'),
  )
  expect(problemsOf({ ...withStatuses(values, many), free: true })).toEqual(
    new Set(['moves']),
  )
})

it('starts a workflow of nodes with one that anybody can own', () => {
  const values = {
    ...valuesOf(definition, undefined, [open, doing, closed]),
    name: 'Steps',
    nodes: true,
  }
  const made = workflowOf(values, undefined, ids.newId, 'Start')
  expect(made).toEqual({
    id: 'new',
    key: 'workflow_new',
    name: 'Steps',
    initialStatusId: 'open',
    statuses: [open, doing, closed],
    transitions: [],
    nodeFlow: {
      startNodeId: 'new',
      inProgressStatusId: 'doing',
      completedStatusId: 'closed',
      nodes: [
        {
          id: 'new',
          name: 'Start',
          completion: 'any',
          assigneeMode: 'direct',
          roleIds: [],
        },
      ],
      edges: [],
    },
  })
  // Somebody else may have added a node while the form was open.
  const [node] = made.nodeFlow?.nodes ?? []
  const newer = {
    ...made,
    ...(made.nodeFlow &&
      node && {
        nodeFlow: { ...made.nodeFlow, nodes: [node, { ...node, id: 'two' }] },
      }),
  }
  const next = putWorkflow(
    { ...definition, workflows: [newer] },
    { ...made, name: 'Phases' },
    new Set(),
  )
  expect(next.workflows).toEqual([{ ...newer, name: 'Phases' }])
})
