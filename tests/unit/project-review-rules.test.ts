import { expect, it } from 'vitest'
import type {
  Conclusion,
  FlowNode,
  NodeFlow,
} from '../../domains/project-settings/src/api'
import {
  nodeOf,
  problemOf,
  putValues,
  valuesOf,
  type NodeValues,
} from '../../domains/project-settings/src/nodes/form'
import {
  newReview,
  reviewIn,
  withOverall,
  type Review,
  type ReviewProblem,
} from '../../domains/project-settings/src/nodes/review'

const passed = { id: 'yes', name: 'Passed', outcome: 'passed' } as const
const failed = { id: 'no', name: 'Not passed', outcome: 'failed' } as const
const neutral = { id: 'other', name: 'Skip', outcome: 'neutral' } as const
const options = [passed, failed, neutral]
const veto = {
  comparison: 'veto',
  whenOptionIds: ['no'],
  optionId: 'no',
} as const
const conclusion = {
  options,
  overall: 'rule',
  rules: [veto],
  fallbackOptionId: 'yes',
} as const
const node: FlowNode = {
  id: 'check',
  name: 'Check',
  completion: 'all',
  assigneeMode: 'direct',
  roleIds: [],
  conclusion,
}
const flow: NodeFlow = {
  startNodeId: node.id,
  inProgressStatusId: 'doing',
  completedStatusId: 'done',
  nodes: [node],
  edges: [],
}
const choices = { fields: [], roles: [] }
const fresh = valuesOf(flow, node, [])
const newId = () => 'new'

function save(values: NodeValues, latest: FlowNode = node) {
  const workflow = {
    id: 'main',
    key: 'main',
    name: 'Main',
    initialStatusId: 'todo',
    statuses: [],
    transitions: [],
    nodeFlow: { ...flow, nodes: [latest] },
  }
  return putValues(
    { ...choices, types: [], forms: [], relations: [], workflows: [workflow] },
    workflow.id,
    { node },
    values,
    newId,
  )
}

function read(before: Conclusion = conclusion) {
  const shown = reviewIn('same', { ...node, conclusion: before })
  if (!shown) throw Error('Missing review')
  return shown
}

function write(review: Review, all = true) {
  const values = { ...fresh, all, review }
  expect(problemOf(flow, { node }, values, choices)).toBeUndefined()
  return save(values)?.workflows.at(0)?.nodeFlow?.nodes.at(0)?.conclusion
}

function refuses(review: Review, reason: ReviewProblem) {
  const values = { ...fresh, review }
  expect(problemOf(flow, { node }, values, choices)).toEqual({
    kind: 'review',
    reason,
  })
  expect(save(values)).toBeUndefined()
}

it('starts with the first failed conclusion and otherwise the first that can end the node', () => {
  const ids = ['no', 'yes']
  const review = newReview(() => ids.pop() ?? '', 'Passed', 'Not passed')
  expect(write(withOverall(review, 'rule', newId))).toStrictEqual({
    ...conclusion,
    options: [passed, failed],
  })
  const more = [
    neutral,
    failed,
    passed,
    { ...failed, id: 'wait', name: 'Wait' },
  ]
  expect(
    write(withOverall({ ...review, options: more }, 'rule', newId)),
  ).toStrictEqual({
    ...conclusion,
    options: more,
    fallbackOptionId: 'other',
  })
})

it('starts without a failed conclusion by asking everyone for the first one', () => {
  const some = [neutral, passed, { ...passed, id: 'go', name: 'Go' }]
  const review = read({ options: some, overall: 'independent' })
  expect(write(withOverall(review, 'rule', newId))).toStrictEqual({
    ...conclusion,
    options: some,
    rules: [
      { comparison: 'unanimous', whenOptionIds: ['other'], optionId: 'other' },
    ],
  })
})

it('writes a whole percentage only for comparisons that need it', () => {
  const before = { ...veto, source: 'personal', extra: { keep: true } } as const
  const review = read({ ...conclusion, rules: [before] })
  const item = review.rules.at(0)
  if (item?.kind !== 'owners') throw Error('Missing owner rule')
  for (const [comparison, most] of [
    ['at_least', 100],
    ['more_than', 99],
  ] as const) {
    const entered = (percent: string) => ({
      ...review,
      rules: [{ ...item, rule: { ...item.rule, comparison, percent } }],
    })
    for (const percent of [0, 60, most])
      expect(write(entered(String(percent)))?.rules).toStrictEqual([
        { ...before, comparison, percent },
      ])
    for (const text of [
      '',
      '-1',
      '0.5',
      '1e1',
      '0x10',
      '60%',
      String(most + 1),
    ])
      refuses(entered(text), { kind: 'percent', number: 1, most })
  }
  for (const comparison of ['veto', 'unanimous'] as const) {
    const rule = { ...item.rule, comparison, percent: '60' }
    expect(
      write({ ...review, rules: [{ ...item, rule }] })?.rules,
    ).toStrictEqual([{ ...before, comparison }])
  }
})

it('requires one to ten rules and gives even identical rules distinct stable ids', () => {
  const rules = Array.from({ length: 10 }, () => veto)
  const before = { ...conclusion, rules }
  const review = read(before)
  expect(review).toStrictEqual(read(before))
  expect(new Set(review.rules.map(({ id }) => id)).size).toBe(10)
  expect(write(review)).toStrictEqual(before)
  refuses({ ...review, rules: [] }, { kind: 'count' })
  refuses(
    { ...review, rules: [...review.rules, ...read().rules] },
    { kind: 'count' },
  )
})

it('names the rule that lost even one answer or its result, in the current order', () => {
  const second = { ...veto, whenOptionIds: ['other', 'no'] }
  const review = read({ ...conclusion, rules: [veto, second] })
  expect(write(review)?.rules).toStrictEqual([veto, second])
  const without = { ...review, options: [passed, failed] }
  refuses(without, { kind: 'choice', number: 2 })
  refuses(
    { ...without, rules: without.rules.toReversed() },
    { kind: 'choice', number: 1 },
  )
  expect(write(without, false)).toStrictEqual({ options: [passed, failed] })
  expect(write(withOverall(without, 'independent', newId))).toStrictEqual({
    options: [passed, failed],
    overall: 'independent',
  })
  expect(write({ ...without, rules: without.rules.slice(0, 1) })).toStrictEqual(
    {
      ...conclusion,
      options: [passed, failed],
    },
  )
  for (const rule of [
    { ...veto, whenOptionIds: [] },
    { ...veto, whenOptionIds: ['no', 'no'] },
    { ...veto, optionId: 'other' },
    {
      ...veto,
      optionId: 'other',
      source: 'elements',
      whenOptionIds: ['failed'],
    },
    { ...second, quorum: 2 },
  ] as const)
    refuses(read({ ...conclusion, options: [passed, failed], rules: [rule] }), {
      kind: 'choice',
      number: 1,
    })
})

it('requires an existing conclusion for when no rule matches', () => {
  refuses({ ...read(), fallbackOptionId: '' }, { kind: 'fallback' })
  refuses({ ...read(), options: [failed, neutral] }, { kind: 'fallback' })
})

it('moves and removes rules made elsewhere without interpreting their extra settings', () => {
  const elements = {
    source: 'elements',
    optionId: 'no',
    whenOptionIds: ['failed'],
    comparison: 'at_least',
    percent: 50,
  } as const
  const quorum = { ...veto, quorum: { future: true }, extra: 'keep' }
  const limited = { ...veto, requiredElementsOnly: false }
  const before = {
    ...conclusion,
    options: [...options, { ...neutral, id: 'failed', name: 'Wait' }],
    rules: [elements, veto, quorum, limited],
  }
  const review = read(before)
  expect(review.rules.map(({ kind }) => kind)).toEqual([
    'foreign',
    'owners',
    'foreign',
    'foreign',
  ])
  expect(write(review)).toStrictEqual(before)
  // An element outcome can be the id of a removed conclusion.
  const reordered = { ...review, options, rules: review.rules.toReversed() }
  expect(write(reordered)?.rules).toStrictEqual([
    limited,
    quorum,
    veto,
    elements,
  ])
  expect(
    write({ ...reordered, rules: reordered.rules.slice(2) })?.rules,
  ).toStrictEqual([veto, elements])
})

it('keeps unsaved rules across both choices of who decides', () => {
  const review = read({
    ...conclusion,
    rules: [{ ...veto, comparison: 'more_than', percent: 0 }],
  })
  const entered = { ...review, fallbackOptionId: 'other' }
  const independent = withOverall(entered, 'independent', newId)
  expect(write(independent)).toStrictEqual({ options, overall: 'independent' })
  const back = withOverall(independent, 'rule', newId)
  expect(write(back, false)).toStrictEqual({ options })
  expect(write(back)).toStrictEqual({
    ...conclusion,
    rules: [{ ...veto, comparison: 'more_than', percent: 0 }],
    fallbackOptionId: 'other',
  })
  expect(
    nodeOf({ ...fresh, all: false }, node, newId).conclusion,
  ).toStrictEqual({ options })
})

it('takes the newest review when somebody else changes it while the node is open', () => {
  const latest = {
    ...node,
    planDeliverables: { fieldIds: ['file'] },
    conclusion: {
      ...conclusion,
      options: [{ ...passed, hidden: true }, failed, neutral],
      rules: [
        { ...veto, quorum: 2, extra: true },
        { ...veto, comparison: 'unanimous' },
      ],
      fallbackOptionId: 'other',
      detail: 'new',
    },
  } as const
  const renamed = save({ ...fresh, name: 'Look' }, latest)
  expect(renamed?.workflows.at(0)?.nodeFlow?.nodes.at(0)).toStrictEqual({
    ...latest,
    name: 'Look',
  })
})

it('keeps new rules when another administrator starts requiring all owners', () => {
  const one = { ...node, completion: 'any', conclusion: { options } } as const
  const opened = valuesOf({ ...flow, nodes: [one] }, one, [])
  const renamed = save({ ...opened, name: 'Look' }, node)
  expect(renamed?.workflows.at(0)?.nodeFlow?.nodes.at(0)).toStrictEqual({
    ...node,
    name: 'Look',
  })
  const back = save({ ...fresh, name: 'Look' }, one)
  expect(back?.workflows.at(0)?.nodeFlow?.nodes.at(0)).toStrictEqual({
    ...one,
    name: 'Look',
  })
})
