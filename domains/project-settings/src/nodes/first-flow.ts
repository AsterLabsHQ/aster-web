import type { FlowNode, NodeFlow, Workflow } from '../api'

// The first workflow of this sort: one node that everybody can go on from.
export function firstFlow(
  statuses: Workflow['statuses'],
  name: string,
  newId: () => string,
): NodeFlow {
  const start: FlowNode = {
    id: newId(),
    name,
    completion: 'any',
    assigneeMode: 'direct',
    roleIds: [],
  }
  const stage = (category: string) =>
    statuses.find((status) => status.category === category)?.id ?? ''
  return {
    startNodeId: start.id,
    inProgressStatusId: stage('in_progress'),
    completedStatusId: stage('done'),
    nodes: [start],
    edges: [],
  }
}
