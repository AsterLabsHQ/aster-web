import { expect, it } from 'vitest'
import {
  nodeOf,
  problemOf,
  valuesOf,
} from '../../domains/project-settings/src/nodes/form'
import type { Flow, NodeState } from '../../domains/work-items/src/nodes/api'
import {
  advance,
  idle,
  type Wait,
} from '../../domains/work-items/src/nodes/progress'

const node = {
  id: 'audit',
  name: 'Audit',
  assigneeMode: 'direct' as const,
  completionTips: 'Contact the owner',
  metadata: { branch: 12 },
}
const project = {
  startNodeId: node.id,
  inProgressStatusId: 'open',
  completedStatusId: 'done',
  nodes: [node],
  edges: [],
}
const entered = valuesOf(project, node, [])
const changed = {
  ...node,
  completionTips: 'Tell both owners',
  metadata: { branch: 14 },
}

it('keeps the latest untouched tips and node metadata, edits and explicitly clears a tip', () => {
  const save = (tip: string) =>
    nodeOf({ ...entered, tip }, changed, () => 'new')
  expect(save(entered.tip)).toMatchObject(changed)
  expect(save('  Ready\nfor release  ')).toMatchObject({
    ...changed,
    completionTips: 'Ready\nfor release',
  })
  expect(save('   ')).not.toHaveProperty('completionTips')
})

it('counts code points, rejects a null character and protects an automatic node on conflict', () => {
  const problem = (tip: string) =>
    problemOf(project, { node }, { ...entered, tip }, { roles: [], fields: [] })
  expect(problem('🚀'.repeat(1000))).toBeUndefined()
  expect(problem('🚀'.repeat(1001))).toEqual({ kind: 'tip' })
  expect(problem('a\0b')).toEqual({ kind: 'tip' })
  const automatic = { ...node, completion: 'automatic' as const }
  expect(
    problemOf(
      { ...project, nodes: [automatic] },
      { node },
      { ...entered, tip: 'Mine' },
      { roles: [], fields: [] },
    ),
  ).toEqual({ kind: 'tipClosed' })
})

const before: NodeState = {
  nodeId: node.id,
  attempt: 3,
  state: 'active',
  confirmedMemberIds: [],
  submissionRevision: 'first',
}
const after: NodeState = {
  ...before,
  state: 'completed',
  confirmedMemberIds: ['me'],
  submissionRevision: 'second',
}
const flow = (
  state: NodeState,
  definition: Flow['definitions'][number] = node,
): Flow => ({
  definitions: [definition],
  nodes: [state],
  forms: new Map(),
  edges: [],
  attempts: [],
})
const waiting = (patch: Partial<Wait> = {}) => {
  const wait: Wait = { before, action: 'confirm', ...patch }
  return { ...idle, waits: new Map([[node.id, wait]]) }
}
const accepted = waiting({ since: 0 })

it('shows the tip once when the accepted action has actually finished this attempt', () => {
  expect(advance(idle, flow(after), 'me')).toBe(idle)
  const sending = waiting()
  expect(advance(sending, flow(after), 'me')).toBe(sending)
  expect(advance(accepted, flow(before), 'me')).toBe(accepted)
  const receipt = advance(accepted, flow(after), 'me')
  expect(receipt.waits.size).toBe(0)
  expect(receipt.notices).toEqual([
    {
      nodeId: node.id,
      name: node.name,
      attempt: 3,
      message: node.completionTips,
    },
  ])
  expect(advance(receipt, flow(after), 'me')).toBe(receipt)
  expect(
    advance({ ...receipt, notices: [] }, flow(after), 'me').notices,
  ).toEqual([])
})

it('distinguishes a last confirmation from another vote between readings', () => {
  const assigneeIds = ['me', 'owner']
  const done = flow(
    { ...after, assigneeIds, confirmedMemberIds: assigneeIds },
    { ...node, completion: 'all' },
  )
  const submit = (confirmedMemberIds: string[]) =>
    waiting({
      since: 0,
      before: { ...before, assigneeIds, confirmedMemberIds },
    })
  expect(advance(submit([]), done, 'me').notices).toEqual([])
  expect(advance(submit(['owner']), done, 'me').notices).toHaveLength(1)
})

it('does not treat a vote, another attempt, someone else finishing, or a return as completion', () => {
  const vote = advance(accepted, flow({ ...after, state: 'active' }), 'me')
  expect(vote.notices).toEqual([])
  expect(advance(vote, flow(after), 'me').notices).toEqual([])
  for (const state of [
    { ...after, attempt: 4 },
    { ...after, state: 'skipped' as const },
    { ...after, confirmedMemberIds: ['other'] },
  ])
    expect(advance(accepted, flow(state), 'me').notices).toEqual([])
  expect(
    advance(waiting({ since: 0, action: 'return' }), flow(after), 'me').notices,
  ).toEqual([])
  expect(
    advance(accepted, flow(after, { ...node, completionTips: ' ' }), 'me')
      .notices,
  ).toEqual([])
  expect(
    advance(
      waiting({ since: 0, action: 'override_confirm' }),
      flow({ ...after, confirmedMemberIds: [] }),
      'me',
    ).notices,
  ).toHaveLength(1)
})
