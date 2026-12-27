import { expect, it } from 'vitest'
import type {
  Flow,
  NodeDefinition,
  NodeState,
} from '../../domains/work-items/src/nodes/api'
import {
  endsWithNext,
  isDone,
  nextStep,
  returnTo,
  stepsOf,
} from '../../domains/work-items/src/nodes/graph'
import {
  needsOf,
  staysOpen,
  type NodeActionKind,
} from '../../domains/work-items/src/nodes/questions'
import type { RecordDetail } from '../../domains/work-items/src/record/api'
import { members, record, recordForm } from '../browser/records'

const node = (nodeId: string, more: Partial<NodeState> = {}): NodeState => ({
  nodeId,
  attempt: 1,
  state: 'active',
  confirmedMemberIds: [],
  ...more,
})
const flowOf = (
  definitions: readonly NodeDefinition[],
  nodes: readonly NodeState[],
  attempts: Flow['attempts'] = [],
): Flow => ({
  definitions,
  nodes,
  attempts,
  edges: [],
  forms: new Map([
    [
      'form',
      {
        fields: [
          { id: 'effort', name: 'Effort', kind: 'number' },
          { id: 'secret', name: 'Secret', kind: 'text' },
        ],
      },
    ],
    [
      'parts',
      {
        fields: [
          {
            id: 'contract',
            name: 'Contract',
            kind: 'compound',
            required: true,
          },
        ],
      },
    ],
  ]),
})

it('opens at the turn of this person, then at what goes on', () => {
  const names = ['a', 'b', 'c'].map((id) => ({ id, name: id }))
  const first = (...nodes: NodeState[]) =>
    nextStep(stepsOf(flowOf(names, nodes)), 'maya')?.state.nodeId
  expect(first(node('a'), node('b', { canSubmit: true }))).toBe('b')
  const mine = { canSubmit: true, confirmedMemberIds: ['maya'] }
  expect(first(node('a', mine), node('b', { canSubmit: true }))).toBe('b')
  expect(first(node('a', { state: 'waiting' }), node('c'))).toBe('c')
  expect(
    first(node('a', { state: 'completed' }), node('b', { state: 'waiting' })),
  ).toBe('b')
  expect(
    first(node('a', { state: 'completed' }), node('b', { state: 'skipped' })),
  ).toBe('b')
  expect(first()).toBeUndefined()
})

it('knows the confirmation that ends a node', () => {
  const step = (
    completion: 'any' | 'all' | undefined,
    confirmedMemberIds: string[],
  ) => ({
    definition: { id: 'a', name: 'A', ...(completion && { completion }) },
    state: node('a', { assigneeIds: ['maya', 'liam'], confirmedMemberIds }),
  })
  expect(endsWithNext(step('all', []), 'maya')).toBe(false)
  expect(endsWithNext(step('all', ['liam']), 'maya')).toBe(true)
  expect(endsWithNext(step('any', []), 'maya')).toBe(true)
  expect(endsWithNext(step(undefined, []), 'maya')).toBe(true)
})

it('sees when the server moved a node', () => {
  const before = node('a', { submissionRevision: '1' })
  const done = (
    more: Partial<NodeState>,
    action: NodeActionKind = 'confirm',
    phase: 'working' | 'late' = 'working',
  ) => isDone({ before, action }, { ...before, ...more }, 'maya', phase)
  expect(done({})).toBe(false)
  expect(done({ attempt: 2 }, 'return')).toBe(true)
  expect(done({ state: 'completed' })).toBe(true)
  expect(
    isDone({ before, action: 'confirm' }, undefined, 'maya', 'working'),
  ).toBe(true)
  // Another owner was faster.
  const other = { submissionRevision: '2', confirmedMemberIds: ['liam'] }
  expect(done(other)).toBe(false)
  expect(done(other, 'override_confirm')).toBe(false)
  expect(done(other, 'return')).toBe(false)
  expect(done(other, 'confirm', 'late')).toBe(true)
  expect(done({ ...other, confirmedMemberIds: ['liam', 'maya'] })).toBe(true)
  const conclusion = { optionId: 'fail', blocked: true }
  expect(done({ ...other, conclusion }, 'override_confirm')).toBe(true)
})

it('shows the last reason for which an item came back', () => {
  const back = (closedAt: string, returnReason: string) => ({
    nodeId: 'b',
    attempt: 1,
    votes: [],
    closedAt,
    returnReason,
    returnTargetNodeId: 'a',
  })
  const flow = flowOf(
    [],
    [],
    [
      back('2026-12-01T09:00:00Z', 'first'),
      back('2026-12-02T09:00:00Z', 'second'),
    ],
  )
  expect(returnTo(flow, node('a'))?.returnReason).toBe('second')
  expect(returnTo(flow, node('b'))).toBeUndefined()
  // The node ended after that, and its turn came again.
  const again = {
    ...flow,
    attempts: [
      ...flow.attempts,
      {
        nodeId: 'a',
        attempt: 2,
        votes: [],
        closedAt: '2026-12-02T19:00:00+08:00',
      },
    ],
  }
  expect(returnTo(again, node('a', { attempt: 2 }))).toBeDefined()
  expect(returnTo(again, node('a', { attempt: 3 }))).toBeUndefined()
  expect(returnTo(flow, node('a', { state: 'completed' }))).toBeUndefined()
})

const options = [
  { id: 'pass', name: 'Approved', outcome: 'passed' },
  { id: 'fail', name: 'Rejected', outcome: 'failed' },
] as const

const detail = {
  record,
  members,
  fields: recordForm.fields,
} as unknown as RecordDetail
function ask(
  kind: NodeActionKind,
  definition: Partial<NodeDefinition>,
  state: Partial<NodeState> = {},
) {
  const step = {
    definition: { id: 'b', name: 'B', ...definition },
    state: node('b', { submitFieldIds: ['effort', 'contract'], ...state }),
  }
  const flow = flowOf([{ id: 'a', name: 'A' }, step.definition], [step.state])
  const type = { id: 'story', name: 'Story', isTask: false, fields: [] }
  const needs = needsOf(kind, flow, step, 'maya', detail, type)
  return {
    questions: needs.questions.map(({ id }) => id),
    fields: needs.form.fields.map(({ name }) => name),
    lacking: needs.form.lacking,
    dialog: needs.dialog,
  }
}

it('shows a tip only on an action that can complete the node', () => {
  const tip = 'Check the file.\nAsk the owner.'
  const withTip = { completionTips: tip }
  const confirm = { kind: 'confirm', tip }
  const form = { kind: 'form', tip }
  expect(ask('confirm', withTip).dialog).toEqual(confirm)
  expect(ask('confirm', { completionTips: '  ' }).dialog).toBeUndefined()
  const automatic = { ...withTip, completion: 'automatic' } as const
  expect(ask('confirm', automatic).dialog).toBeUndefined()
  expect(ask('confirm', { ...withTip, formId: 'form' }).dialog).toEqual(form)
  const review = { ...withTip, conclusion: { options } }
  expect(ask('confirm', review).dialog).toEqual(form)
  expect(ask('override_confirm', withTip).dialog).toEqual(form)
  expect(ask('return', withTip).dialog?.tip).toBeUndefined()
  const all = { ...withTip, completion: 'all' } as const
  const both = { assigneeIds: ['maya', 'liam'] }
  expect(ask('confirm', all, both).dialog).toBeUndefined()
  const last = { ...both, confirmedMemberIds: ['liam'] }
  expect(ask('confirm', all, last).dialog).toEqual(confirm)
})

it('asks only for what the server takes', () => {
  expect(ask('confirm', {})).toEqual({
    questions: [],
    fields: [],
    lacking: [],
    dialog: undefined,
  })
  expect(ask('confirm', { formId: 'form' }).fields).toEqual(['Effort'])
  // The others still have to confirm.
  const both = { assigneeIds: ['maya', 'liam'] }
  expect(
    ask('confirm', { formId: 'form', completion: 'all' }, both).dialog,
  ).toBeUndefined()
  const conclusion = { options, overall: 'independent' } as const
  expect(
    ask('confirm', { completion: 'all', conclusion }, both).questions,
  ).toEqual(['conclusion', 'comment'])
  const last = { ...both, confirmedMemberIds: ['liam'] }
  expect(
    ask('confirm', { completion: 'all', conclusion }, last).questions,
  ).toEqual(['conclusion', 'overall', 'comment'])
  // A single owner decides alone.
  expect(
    ask(
      'confirm',
      { completion: 'all', conclusion: { ...conclusion, comment: 'none' } },
      { assigneeIds: ['maya'] },
    ).questions,
  ).toEqual(['conclusion'])
  expect(ask('override_confirm', { conclusion }).questions).toEqual([
    'overall',
    'reason',
  ])
  expect(
    ask('return', { formId: 'form' }, { returnTargetNodeIds: ['a'] }),
  ).toMatchObject({
    questions: ['target', 'reason'],
    fields: [],
    dialog: { kind: 'form' },
  })

  expect(ask('confirm', { formId: 'parts' })).toMatchObject({
    fields: [],
    lacking: ['Contract'],
    dialog: { kind: 'form' },
  })
})

it('knows the conclusion that keeps a node open', () => {
  const stays = (
    definition: Partial<NodeDefinition['conclusion']> & {
      completion?: 'any' | 'all'
    },
    questions: ('conclusion' | 'overall')[],
    answers: [string, string][],
    kind: NodeActionKind = 'confirm',
  ) => {
    const { completion = 'any', ...conclusion } = definition
    return staysOpen(
      {
        definition: {
          id: 'b',
          name: 'B',
          completion,
          conclusion: { options, requirePass: true, ...conclusion },
        },
        state: node('b'),
      },
      kind,
      questions.map((id) => ({ id, required: true })),
      new Map(answers),
    )
  }
  expect(stays({}, ['conclusion'], [['conclusion', 'fail']])).toBe(true)
  expect(stays({}, ['conclusion'], [['conclusion', 'pass']])).toBe(false)
  expect(
    stays({}, ['overall'], [['overall', 'fail']], 'override_confirm'),
  ).toBe(false)
  // The rule of the server decides.
  expect(
    stays({ completion: 'all' }, ['conclusion'], [['conclusion', 'fail']]),
  ).toBe(false)
  // The last owner still has to choose for all.
  const last = { completion: 'all', overall: 'independent' } as const
  const both: ('conclusion' | 'overall')[] = ['conclusion', 'overall']
  expect(stays(last, both, [['conclusion', 'fail']])).toBe(false)
  expect(
    stays(last, both, [
      ['conclusion', 'pass'],
      ['overall', 'fail'],
    ]),
  ).toBe(true)
})
