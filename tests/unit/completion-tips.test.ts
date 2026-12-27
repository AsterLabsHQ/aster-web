import { expect, it } from 'vitest'
import {
  nodeOf,
  problemOf,
  valuesOf,
} from '../../domains/project-settings/src/nodes/form'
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
