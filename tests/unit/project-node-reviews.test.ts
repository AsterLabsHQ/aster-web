import { expect, it } from 'vitest'
import type {
  Definition,
  FlowNode,
  NodeFlow,
} from '../../domains/project-settings/src/api'
import {
  nodeOf,
  problemOf,
  putValues,
  valuesOf,
  type NodeProblem,
  type NodeTarget,
  type NodeValues,
} from '../../domains/project-settings/src/nodes/form'
import {
  fixedIds,
  newReview,
  reviewIn,
  type Review,
} from '../../domains/project-settings/src/nodes/review'
import {
  rulesFor,
  withRule,
  withWay,
} from '../../domains/project-settings/src/nodes/ways'

const passed = { id: 'yes', name: 'Passed', outcome: 'passed' } as const
const failed = { id: 'no', name: 'Not passed', outcome: 'failed' } as const
const neutral = { id: 'other', name: 'Skip', outcome: 'neutral' } as const
const options = [passed, failed]
const review: Review = { options, comment: 'optional', requirePass: false }
const node: FlowNode = {
  id: 'check',
  name: 'Check',
  completion: 'any',
  assigneeMode: 'direct',
  roleIds: [],
}
const build = { from: node.id, to: 'build' }
const ship = { from: node.id, to: 'ship' }
const flowOf = (first: FlowNode): NodeFlow => ({
  startNodeId: first.id,
  inProgressStatusId: 'doing',
  completedStatusId: 'done',
  nodes: [first, { ...node, id: 'build' }, { ...node, id: 'ship' }],
  edges: [build, ship],
})
const flow = flowOf(node)
const choices = { fields: [], roles: [] }
const fresh = valuesOf(flow, node, [])
const newId = () => 'new'

function save(now: NodeFlow, target: NodeTarget, values: NodeValues) {
  const definition: Definition = {
    ...choices,
    types: [],
    forms: [],
    relations: [],
    workflows: [
      {
        id: 'main',
        key: 'main',
        name: 'Main',
        initialStatusId: 'todo',
        statuses: [],
        transitions: [],
        nodeFlow: now,
      },
    ],
  }
  return putValues(definition, 'main', target, values, newId)
}

function refuses(
  now: NodeFlow,
  target: NodeTarget,
  values: NodeValues,
  problem: NodeProblem,
) {
  expect(problemOf(now, target, values, choices)).toEqual(problem)
  expect(save(now, target, values)).toBeUndefined()
}

it('starts a review in the language of the person making the node', () => {
  const ids = ['no', 'yes']
  const first = newReview(() => ids.pop() ?? '', '通过', '未通过')
  const values = {
    ...valuesOf(flow, undefined, []),
    name: 'Review',
    duration: '1',
    review: first,
  }
  const target = { of: node, side: 'after' } as const
  const saved = save(flow, target, values)?.workflows.at(0)?.nodeFlow
  expect(saved?.nodes.at(1)).toStrictEqual({
    ...node,
    id: 'new',
    name: 'Review',
    baseDurationWorkdays: 1,
    conclusion: {
      options: [
        { ...passed, name: '通过' },
        { ...failed, name: '未通过' },
      ],
    },
  })
  refuses(flow, target, { ...values, duration: '367' }, { kind: 'duration' })
})

it('accepts whole workdays from one through 366 or no duration', () => {
  const before = { ...node, baseDurationWorkdays: 3 }
  const values = valuesOf(flow, before, [])
  expect(values.duration).toBe('3')
  for (const duration of ['1', '366']) {
    const entered = { ...values, duration }
    expect(problemOf(flow, { node }, entered, choices)).toBeUndefined()
    expect(nodeOf(entered, before, newId).baseDurationWorkdays).toBe(
      Number(duration),
    )
  }
  expect(nodeOf({ ...values, duration: '' }, before, newId)).toStrictEqual(node)
  for (const duration of ['0', '-1', '367', '1.5', '1e2', '0x10', '1 day'])
    refuses(flow, { node }, { ...values, duration }, { kind: 'duration' })
})

it('leaves the duration out of a milestone even with an invalid entry', () => {
  const before = { ...node, baseDurationWorkdays: 3 }
  const values = { ...fresh, milestone: true, duration: '0' }
  const saved = save(flowOf(before), { node: before }, values)
  expect(saved?.workflows.at(0)?.nodeFlow?.nodes.at(0)).toStrictEqual({
    ...node,
    milestone: true,
  })
})

it('leaves the review and duration of a shared node to the project', () => {
  const shared = { ...node, resourceId: 'shared', baseDurationWorkdays: 7 }
  const changed = { ...fresh, duration: '0', review, name: 'New name' }
  const saved = save(flowOf(shared), { node }, changed)
  expect(saved?.workflows.at(0)?.nodeFlow?.nodes.at(0)).toStrictEqual({
    ...shared,
    name: 'New name',
  })
})

it('keeps the review exactly as it came, including omitted defaults', () => {
  const extra = { options: [{ ...passed, rank: 1 }, failed], detail: 'keep' }
  for (const conclusion of [
    extra,
    { ...extra, comment: 'optional', requirePass: false },
    { ...extra, comment: 'required', requirePass: true },
  ] as const) {
    const before = { ...node, conclusion }
    const values = valuesOf(flow, before, [])
    const shown = reviewIn(values.review, before)
    expect(shown?.comment).toBe(
      'comment' in conclusion ? conclusion.comment : 'optional',
    )
    expect(shown?.requirePass).toBe(
      'requirePass' in conclusion && conclusion.requirePass,
    )
    expect(nodeOf(values, before, newId)).toStrictEqual(before)
  }
})

it('asks the last owner to decide only when all confirm', () => {
  const changed = { ...review, comment: 'required', requirePass: true } as const
  const all = nodeOf({ ...fresh, all: true, review: changed }, node, newId)
  expect(all.conclusion).toStrictEqual({ ...changed, overall: 'independent' })
  const values = valuesOf(flow, all, [])
  expect(
    nodeOf({ ...values, all: false }, all, newId).conclusion,
  ).toStrictEqual(changed)
  expect(
    nodeOf({ ...values, review: undefined }, all, newId),
  ).not.toHaveProperty('conclusion')
})

it('keeps the ids in a new order and drops requirePass without a failed outcome', () => {
  const before = { ...node, conclusion: { options, requirePass: true } }
  const changed: Review = {
    ...review,
    options: [{ ...failed, name: '  Skip ', outcome: 'neutral' }, passed],
    comment: 'none',
    requirePass: true,
  }
  expect(
    nodeOf({ ...fresh, review: changed }, before, newId).conclusion,
  ).toStrictEqual({
    options: [{ ...neutral, id: failed.id }, passed],
    comment: 'none',
  })
})

it('requires two to ten named conclusions and one that can end the node', () => {
  const ten = Array.from({ length: 10 }, (_, index) => ({
    ...neutral,
    id: String(index),
    name: String(index).repeat(40),
  }))
  const values = { ...fresh, review: { ...review, options: ten } }
  expect(problemOf(flow, { node }, values, choices)).toBeUndefined()
  for (const [reason, entries] of [
    ['count', [passed]],
    ['count', [...ten, failed]],
    ['name', [passed, { ...failed, name: '  ' }]],
    ['long', [passed, { ...failed, name: 'x'.repeat(41) }]],
    ['duplicate', [passed, { ...failed, name: '  pAssEd ' }]],
    ['failed', [failed, { ...passed, outcome: 'failed' }]],
  ] as const)
    refuses(
      flow,
      { node },
      { ...fresh, review: { ...review, options: entries } },
      { kind: 'review', reason },
    )
})

it('takes a way after one of the chosen conclusions and needs another way out', () => {
  expect(rulesFor(flow.edges, build, [])).not.toContain('review')
  expect(rulesFor(flow.edges, build, [], review)).toContain('review')
  const first = withRule(build, 'review', [])
  expect(first).toStrictEqual({ ...build, conclusionIds: [] })
  const lost = { kind: 'lost', nodeId: 'build' } as const
  refuses(flow, { node }, { ...fresh, review, ways: [first, ship] }, lost)

  const after = { ...build, conclusionIds: ['no', 'other'] }
  const other = withRule(ship, 'otherwise', [])
  const ways = withWay([after, ship], other)
  const values = {
    ...fresh,
    review: { ...review, options: [...options, neutral] },
    ways,
  }
  const saved = save(flow, { node }, values)?.workflows.at(0)?.nodeFlow
  expect(saved?.edges).toStrictEqual([after, { ...ship, otherwise: true }])
  expect(withWay(ways, withRule(after, 'always', []))).toStrictEqual([
    build,
    ship,
  ])
  const firstNode = saved?.nodes.at(0)
  if (!saved || !firstNode) throw Error('missing review')
  const reopened = valuesOf(saved, firstNode, [])
  refuses(saved, { node: firstNode }, { ...reopened, review }, lost)
  refuses(saved, { node: firstNode }, { ...reopened, review: undefined }, lost)
  refuses(
    flow,
    { node },
    { ...values, ways: [after, { ...ship, conclusionIds: ['yes'] }] },
    { kind: 'stuck', name: node.name },
  )
})

const personal = {
  optionId: 'no',
  whenOptionIds: ['yes'],
  comparison: 'veto',
} as const
const elements = {
  source: 'elements',
  optionId: 'no',
  whenOptionIds: ['failed'],
  comparison: 'at_least',
  percent: 50,
  requiredElementsOnly: true,
} as const
const ruled = {
  ...node,
  completion: 'all',
  conclusion: {
    options: [...options, neutral, { ...neutral, id: 'failed', name: 'Wait' }],
    overall: 'rule',
    rules: [personal, elements],
    fallbackOptionId: 'other',
  },
} as const

it('keeps the result, personal answers and fallback free from removal', () => {
  const now = flowOf(ruled)
  const values = valuesOf(now, ruled, [])
  expect(nodeOf(values, ruled, newId)).toStrictEqual(ruled)
  const fixed = fixedIds(ruled)
  const reason = { kind: 'review', reason: 'rules' } as const
  for (const id of ['yes', 'no', 'other']) {
    expect(fixed).toContain(id)
    const rest = ruled.conclusion.options.filter((item) => item.id !== id)
    refuses(
      now,
      { node: ruled },
      { ...values, review: { ...review, options: rest } },
      reason,
    )
  }
  refuses(now, { node: ruled }, { ...values, all: false }, reason)
  // An outcome of an element can also be the id of an unrelated conclusion.
  expect(fixed).not.toContain('failed')
  const without = {
    ...values,
    review: { ...review, options: [...options, neutral] },
  }
  expect(problemOf(now, { node: ruled }, without, choices)).toBeUndefined()
})

it('leaves rule settings out when the last owner takes over', () => {
  const now = flowOf(ruled)
  const values = valuesOf(now, ruled, [])
  const changed = {
    ...values,
    review: {
      ...review,
      options: ruled.conclusion.options,
      overall: 'independent',
    },
  } as const
  const saved = save(now, { node: ruled }, changed)
  expect(
    saved?.workflows.at(0)?.nodeFlow?.nodes.at(0)?.conclusion,
  ).toStrictEqual({
    options: ruled.conclusion.options,
    overall: 'independent',
  })
})

it('reads the newest rules and deliverables when another person changes the node', () => {
  const before: FlowNode = {
    ...node,
    completion: 'all',
    conclusion: { options: ruled.conclusion.options, overall: 'independent' },
  }
  const target = { node: before }
  const values = valuesOf(flowOf(before), before, [])
  const latest = {
    ...ruled,
    planDeliverables: { fieldIds: ['file'] },
    conclusion: {
      ...ruled.conclusion,
      rules: [{ ...personal, quorum: 2, extra: true }, elements],
      options: [{ ...passed, hidden: true }, failed, neutral],
      detail: 'new',
    },
  }
  const now = flowOf(latest)
  const renamed = { ...passed, name: 'Approved' }
  const change = {
    ...values,
    review: { ...review, options: [renamed, failed, neutral] },
  }
  const saved = save(now, target, change)?.workflows.at(0)?.nodeFlow
  expect(saved?.nodes.at(0)).toStrictEqual({
    ...latest,
    conclusion: {
      ...latest.conclusion,
      options: [{ ...renamed, hidden: true }, failed, neutral],
    },
  })
  refuses(
    now,
    target,
    { ...values, review },
    { kind: 'review', reason: 'rules' },
  )
  // Whoever did not touch the review keeps what the other person made of it.
  const named = save(now, target, { ...values, name: 'Look' })
  expect(named?.workflows.at(0)?.nodeFlow?.nodes.at(0)).toStrictEqual({
    ...latest,
    name: 'Look',
  })
  const without = save(now, target, { ...values, review: undefined })
  expect(without?.workflows.at(0)?.nodeFlow?.nodes.at(0)).not.toHaveProperty(
    'conclusion',
  )
  refuses(now, target, { ...change, milestone: true }, { kind: 'milestone' })
})
