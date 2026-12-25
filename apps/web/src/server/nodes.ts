import { newKey } from '@aster/platform/browser'
import { HttpError } from '@aster/transport'
import { connectNodes } from '@aster/transport/nodes'
import type { NodeRefusal, NodesApi } from '@aster/work-items/nodes'
import { settle, type Server } from './guard'

const reasons = new Map<string, NodeRefusal>([
  ['node_already_confirmed', 'confirmed'],
  ['node_conclusion_unchanged', 'unchanged'],
  ['node_work_time_required', 'workTime'],
  ['node_assignee_required', 'owners'],
])
function nodeRefusal(error: unknown): NodeRefusal {
  if (!(error instanceof HttpError)) return 'failed'
  const reason = reasons.get(error.code)
  if (reason !== undefined) return reason
  switch (error.status) {
    case 400:
      return 'invalid'
    case 403:
      return 'forbidden'
    case 404:
      return 'gone'
    case 409:
      return error.code.startsWith('idempotency_') ? 'failed' : 'stale'
    default:
      return 'failed'
  }
}

export function openNodes({ token, guard }: Server): NodesApi {
  const api = connectNodes(token)
  const settled = settle(guard, nodeRefusal)
  return {
    read: async (place, signal) => {
      const { nodeFlow, forms, ...rest } = await guard(
        api.readNodeFlow(place, signal),
      )
      return {
        ...rest,
        definitions: nodeFlow.nodes,
        edges: nodeFlow.edges,
        forms: new Map(Object.entries(forms)),
      }
    },
    newKey,
    act: ({ nodeId, ...place }, key, action) =>
      settled(
        api.actOnNode({ ...place, nodeId }, key, action).then(() => undefined),
      ),
  }
}
