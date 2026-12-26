import { expect, it } from 'vitest'
import type {
  Field,
  FlowNode,
  NodeFlow,
} from '../../domains/project-settings/src/api'
import {
  canDrop,
  dropNode,
  insertAfter,
  insertBeside,
  isWhole,
  putNode,
  stuckIn,
} from '../../domains/project-settings/src/nodes/graph'
import {
  canBeMilestone,
  nodeOf,
  placesOf,
  problemOf,
  rolesFor,
  valuesOf,
} from '../../domains/project-settings/src/nodes/form'
import {
  decidersOf,
  lostWay,
  rulesFor,
  withRule,
  withWay,
} from '../../domains/project-settings/src/nodes/ways'

const waysOf = ({ edges }: NodeFlow, id: string) =>
  edges.filter(({ from }) => from === id)

const node = (id: string, more: object = {}): FlowNode => ({
  id,
  name: id,
  completion: 'any',
  assigneeMode: 'direct',
  roleIds: [],
  ...more,
})
const urgency: Field = {
  id: 'urgent',
  key: 'urgent',
  name: 'Urgent',
  kind: 'boolean',
}
const size: Field = {
  ...urgency,
  id: 'size',
  kind: 'select',
  options: [{ id: 'small', label: 'Small' }],
}
const urgent = { fieldId: 'urgent', equals: true }
// plan → build → check, and an urgent item goes straight from plan to ship.
const flow: NodeFlow = {
  startNodeId: 'plan',
  inProgressStatusId: 'doing',
  completedStatusId: 'done',
  nodes: [
    node('plan'),
    node('build'),
    node('check', { returnToNodeIds: ['build'] }),
    node('ship'),
  ],
  edges: [
    { from: 'plan', to: 'build', otherwise: true },
    { from: 'plan', to: 'ship', condition: urgent },
    { from: 'build', to: 'check' },
    { from: 'check', to: 'ship' },
  ],
}
const ways = ({ edges }: NodeFlow) =>
  edges.map(({ from, to }) => from + '>' + to).sort()
const newId = () => 'new'
function never(): never {
  throw Error('missing')
}

it('knows a flow that it can draw', () => {
  expect(isWhole(flow)).toBe(true)
  const loop = { from: 'ship', to: 'build' }
  expect(isWhole({ ...flow, edges: [...flow.edges, loop] })).toBe(false)
  expect(isWhole({ ...flow, nodes: [...flow.nodes, node('lost')] })).toBe(false)
  expect(isWhole({ ...flow, startNodeId: '' })).toBe(false)
  const nowhere = { from: 'plan', to: 'gone' }
  expect(isWhole({ ...flow, edges: [...flow.edges, nowhere] })).toBe(false)
})

it('puts a node into the way on', () => {
  const next = insertAfter(flow, 'build', node('new'))
  expect(ways(next)).toEqual([
    'build>new',
    'check>ship',
    'new>check',
    'plan>build',
    'plan>ship',
  ])
  expect(next.nodes.map(({ id }) => id)).toEqual([
    'plan',
    'build',
    'new',
    'check',
    'ship',
  ])
  expect(isWhole(next)).toBe(true)
  // The conditions stay with the node that decides them.
  const branch = insertAfter(flow, 'plan', node('new'))
  expect(branch.edges).toEqual([...flow.edges, { from: 'plan', to: 'new' }])
  expect(insertAfter(flow, 'ship', node('new')).edges.at(-1)).toEqual({
    from: 'ship',
    to: 'new',
  })
})

it('puts a node beside another', () => {
  const next = insertBeside(flow, 'check', node('new'))
  expect(ways(next)).toEqual([
    'build>check',
    'build>new',
    'check>ship',
    'new>ship',
    'plan>build',
    'plan>ship',
  ])
  expect(isWhole(next)).toBe(true)
})

it('joins what a node leaves behind', () => {
  const next = dropNode(flow, 'build')
  expect(next.edges).toEqual([
    { from: 'plan', to: 'ship', condition: urgent },
    { from: 'check', to: 'ship' },
    { from: 'plan', to: 'check', otherwise: true },
  ])
  // Work cannot go back to it any more.
  expect(next.nodes.find(({ id }) => id === 'check')).not.toHaveProperty(
    'returnToNodeIds',
  )
  expect(isWhole(next)).toBe(true)
  // Without a condition there is no otherwise.
  expect(dropNode(flow, 'ship').edges).toEqual([
    { from: 'plan', to: 'build' },
    { from: 'build', to: 'check' },
  ])
})

it('makes one way of two that lead to the same node', () => {
  const next = dropNode(dropNode(flow, 'check'), 'build')
  // Urgent or not, an item goes there.
  expect(next.edges).toEqual([{ from: 'plan', to: 'ship' }])
  expect(stuckIn(next)).toBeUndefined()
})

it('keeps a node that an item could not go on without', () => {
  const end = {
    ...flow,
    nodes: flow.nodes.filter(({ id }) => id !== 'check'),
    edges: flow.edges.slice(0, 2),
  }
  expect(canDrop(end, 'build')).toBe(false)
  expect(canDrop(end, 'ship')).toBe(true)
})

it('gives the start to the only node after it', () => {
  expect(canDrop(flow, 'plan')).toBe(false)
  const line = dropNode(flow, 'ship')
  expect(canDrop(line, 'plan')).toBe(true)
  const next = dropNode(line, 'plan')
  expect(next.startNodeId).toBe('build')
  expect(isWhole(next)).toBe(true)
  expect(canDrop(dropNode(next, 'check'), 'build')).toBe(false)
})

it('takes out what names a node that goes', () => {
  const known = {
    ...flow,
    activityDependencies: [
      { targetNodeId: 'ship', predecessorNodeId: 'build', kind: 'x' },
      { targetNodeId: 'ship', predecessorNodeId: 'check', kind: 'x' },
    ],
    scheduleRules: [{ sourceNodeId: 'plan', targetNodeId: 'build' }],
    crossProjectDateRulePresets: [{ id: 'one', nodeId: 'build' }],
    planDraftPermissions: { editRoleIds: ['owner'] },
  }
  expect(dropNode(known, 'build')).toMatchObject({
    activityDependencies: [
      { targetNodeId: 'ship', predecessorNodeId: 'check', kind: 'x' },
    ],
    scheduleRules: [],
    crossProjectDateRulePresets: [],
    planDraftPermissions: { editRoleIds: ['owner'] },
  })
})

it('changes what comes before a node', () => {
  const check = flow.nodes[2] ?? node('check')
  // Now both go on at the same time.
  const next = putNode(flow, check, ['plan'], [])
  expect(ways(next)).toEqual([
    'check>ship',
    'plan>build',
    'plan>check',
    'plan>ship',
  ])
  expect(next.nodes[2]).not.toHaveProperty('returnToNodeIds')
  // A way that stays keeps its condition.
  const ship = flow.nodes[3] ?? node('ship')
  expect(putNode(flow, ship, ['plan', 'build'], []).edges).toContainEqual({
    from: 'plan',
    to: 'ship',
    condition: urgent,
  })
})

it('offers only places that make no loop', () => {
  const { before, back } = placesOf(flow, 'check', ['build'])
  expect(before.map(({ id }) => id)).toEqual(['plan', 'build'])
  expect(back.map(({ id }) => id)).toEqual(['plan', 'build'])
  expect(placesOf(flow, 'check', ['plan']).back.map(({ id }) => id)).toEqual([
    'plan',
  ])
})

it('changes nothing when somebody only opens and saves a node', () => {
  const nodes = [
    ...flow.nodes,
    node('auto', { completion: 'automatic', assigneeMode: '' }),
    node('shared', { resourceId: 'review', assigneeMode: '' }),
    node('scope', {
      assigneeMode: 'role_scope',
      roleIds: ['owner'],
      assigneeDefaults: { rules: [] },
      baseDurationWorkdays: 3,
    }),
    { id: 'linked', name: 'linked', completion: 'all', roleIds: ['owner'] },
  ] as const
  for (const one of nodes) {
    const values = valuesOf(flow, one)
    expect(nodeOf(values, one, newId)).toEqual(one)
  }
})

it('drops what no longer fits a node', () => {
  const before = node('one', {
    assigneeMode: 'role_scope',
    roleIds: ['owner', 'tester'],
    assigneeDefaults: { rules: [] },
    baseDurationWorkdays: 3,
  })
  const values = valuesOf(flow, before)
  expect(
    nodeOf({ ...values, roleIds: ['owner'], milestone: true }, before, newId),
  ).toEqual({
    id: 'one',
    name: 'one',
    completion: 'any',
    assigneeMode: 'role_scope',
    roleIds: ['owner'],
    milestone: true,
  })
  expect(canBeMilestone(before)).toBe(true)
  const work = { ...before, planDeliverables: {} }
  expect(canBeMilestone(work)).toBe(false)
})

it('says what stops a node', () => {
  const ship = flow.nodes[3] ?? node('ship')
  const build = flow.nodes[1] ?? node('build')
  const values = valuesOf(flow, ship)
  expect(problemOf(flow, ship, values, [])).toBeUndefined()
  expect(problemOf(flow, ship, { ...values, beforeIds: [] }, [])).toEqual({
    kind: 'before',
  })
  expect(problemOf(flow, ship, { ...values, owners: 'roles' }, [])).toEqual({
    kind: 'roles',
  })
  // An item that is not urgent could not leave the plan.
  const line = {
    ...flow,
    edges: [...flow.edges, { from: 'plan', to: 'check' }].filter(
      ({ to }) => to !== 'build',
    ),
    nodes: flow.nodes.filter(({ id }) => id !== 'build'),
  }
  const check = line.nodes[1] ?? node('check')
  expect(stuckIn(line)).toBeUndefined()
  expect(
    problemOf(
      {
        ...line,
        nodes: [...line.nodes, build],
        edges: [...line.edges, { from: 'ship', to: 'build' }],
      },
      check,
      { ...valuesOf(line, check), beforeIds: ['build'] },
      [],
    ),
  ).toEqual({ kind: 'stuck', name: 'plan' })
  // The start has nothing before it.
  const plan = flow.nodes[0] ?? node('plan')
  expect(problemOf(flow, plan, valuesOf(flow, plan), [urgency])).toBeUndefined()
})

it('offers the roles that every type of the workflow has', () => {
  const type = (id: string, roleIds: string[], workflowIds: string[]) => ({
    id,
    key: id,
    name: id,
    fieldBindings: [],
    roleIds,
    workflowIds,
  })
  const role = (id: string) => ({ id, key: id, name: id })
  const definition = {
    relations: [],
    fields: [],
    forms: [],
    workflows: [],
    roles: ['owner', 'tester', 'writer'].map(role),
    types: [
      type('story', ['owner', 'tester'], ['main']),
      type('bug', ['owner'], ['main']),
      type('page', ['writer'], []),
    ],
  }
  const ids = (workflowId: string, chosen: string[] = []) =>
    rolesFor(definition, workflowId, chosen).map(({ id }) => id)
  expect(ids('main')).toEqual(['owner'])
  expect(ids('main', ['writer'])).toEqual(['owner', 'writer'])
  expect(ids('unused')).toEqual(['owner', 'tester', 'writer'])
})

it('changes when an item takes a way', () => {
  const [build = never(), ship = never()] = waysOf(flow, 'plan')
  const ways = [build, ship]
  const fields = [urgency, size]
  expect(rulesFor(ways, build, fields)).toEqual([
    'always',
    'condition',
    'otherwise',
  ])
  // Nothing else decides, so there is no otherwise.
  expect(rulesFor(ways, ship, fields)).toEqual(['always', 'condition'])
  expect(rulesFor(ways, build, [])).toEqual(['always', 'otherwise'])
  const review = { from: 'plan', to: 'check', conclusionIds: ['no'] }
  expect(rulesFor([build, review], review, [])).toEqual(['always', 'review'])

  expect(withRule(ship, 'condition', fields)).toBe(ship)
  expect(withRule(build, 'condition', [size])).toEqual({
    from: 'plan',
    to: 'build',
    condition: { fieldId: 'size', equals: 'small' },
  })
  // The last condition takes the otherwise along.
  expect(withWay(ways, withRule(ship, 'always', fields))).toEqual([
    { from: 'plan', to: 'build' },
    { from: 'plan', to: 'ship' },
  ])
  // Only one way is for everything else.
  const three = [build, ship, { from: 'plan', to: 'check' }]
  const next = withWay(three, { from: 'plan', to: 'check', otherwise: true })
  expect(next).toEqual([
    { from: 'plan', to: 'build' },
    ship,
    { from: 'plan', to: 'check', otherwise: true },
  ])
})

it('needs a rule for every item, and one that can still hold', () => {
  const plan = flow.nodes[0] ?? node('plan')
  const values = valuesOf(flow, plan)
  const [build = never(), ship = never()] = values.ways
  const stuck = [{ ...ship, to: 'build' }, ship]
  expect(problemOf(flow, plan, { ...values, ways: stuck }, [urgency])).toEqual({
    kind: 'stuck',
    name: 'plan',
  })
  expect(problemOf(flow, plan, values, [])).toEqual({
    kind: 'lost',
    nodeId: 'ship',
  })
  const gone = { ...ship, condition: { fieldId: 'size', equals: 'big' } }
  expect(lostWay([build, gone], [size])).toBe(gone)
  const always = { from: 'plan', to: 'ship' }
  expect(waysOf(putNode(flow, plan, [], [build, always]), 'plan')).toEqual([
    { from: 'plan', to: 'build' },
    always,
  ])
})

it('lets only fields decide that every item has and everybody sees', () => {
  const type = (id: string, fieldBindings: object[]) => ({
    id,
    key: id,
    name: id,
    fieldBindings: fieldBindings as { fieldId: string }[],
    roleIds: [],
    workflowIds: ['main'],
  })
  const secret = { ...urgency, id: 'secret' }
  const definition = {
    relations: [],
    forms: [],
    workflows: [],
    roles: [],
    fields: [urgency, size, secret, { ...urgency, id: 'text', kind: 'text' }],
    types: [
      type('story', [
        { fieldId: 'urgent' },
        { fieldId: 'size' },
        { fieldId: 'text' },
        { fieldId: 'secret', readRoleIds: ['owner'] },
      ]),
      type('bug', [
        { fieldId: 'urgent' },
        { fieldId: 'text' },
        { fieldId: 'secret' },
      ]),
    ],
  } as const
  expect(decidersOf(definition, 'main')).toEqual([urgency])
})
