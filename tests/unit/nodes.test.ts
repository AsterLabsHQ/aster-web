import { expect, it } from 'vitest'
import type {
  Flow,
  NodeDefinition,
  NodeState,
} from '../../domains/work-items/src/nodes/api'
import {
  endsWithNext,
  hasMoved,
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
  ]),
})

it('opens at the turn of this person, then at what goes on', () => {
  const names = ['a', 'b', 'c'].map((id) => ({ id, name: id }))
  const first = (...nodes: NodeState[]) =>
    nextStep(stepsOf(flowOf(names, nodes)))?.state.nodeId
  expect(first(node('a'), node('b', { canSubmit: true }))).toBe('b')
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
  expect(hasMoved(before, { ...before })).toBe(false)
  for (const more of [
    { attempt: 2 },
    { state: 'completed' },
    { submissionRevision: '2' },
    { confirmedMemberIds: ['maya'] },
  ] as const)
    expect(hasMoved(before, { ...before, ...more })).toBe(true)
  expect(hasMoved(before, undefined)).toBe(true)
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
  expect(returnTo(flow, node('a', { state: 'completed' }))).toBeUndefined()
})

it('asks only for what the server takes', () => {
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
      state: node('b', { submitFieldIds: ['effort'], ...state }),
    }
    const flow = flowOf([{ id: 'a', name: 'A' }, step.definition], [step.state])
    const type = { id: 'story', name: 'Story', isTask: false }
    const needs = needsOf(kind, flow, step, 'maya', detail, type)
    return {
      questions: needs.questions.map(({ id }) => id),
      fields: needs.form.fields.map(({ name }) => name),
      nothing: needs.nothing,
    }
  }
  expect(ask('confirm', {})).toEqual({
    questions: [],
    fields: [],
    nothing: true,
  })
  expect(ask('confirm', { formId: 'form' }).fields).toEqual(['Effort'])
  // The others still have to confirm.
  const both = { assigneeIds: ['maya', 'liam'] }
  expect(
    ask('confirm', { formId: 'form', completion: 'all' }, both).nothing,
  ).toBe(true)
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
  ).toEqual({ questions: ['target', 'reason'], fields: [], nothing: false })

  const step = {
    definition: {
      id: 'b',
      name: 'B',
      conclusion: { options, requirePass: true },
    },
    state: node('b'),
  }
  expect(staysOpen(step, 'confirm', new Map([['conclusion', 'fail']]))).toBe(
    true,
  )
  expect(staysOpen(step, 'confirm', new Map([['conclusion', 'pass']]))).toBe(
    false,
  )
  expect(
    staysOpen(step, 'override_confirm', new Map([['overall', 'fail']])),
  ).toBe(false)
})
