import type { FlowEdge, FlowNode, NodeFlow } from '../api'

// The server refuses more.
export const mostNodes = 50

// The app does not show these yet, but they name nodes.
type Known = NodeFlow & {
  readonly activityDependencies?: readonly {
    readonly targetNodeId: string
    readonly predecessorNodeId: string
  }[]
  readonly scheduleRules?: readonly {
    readonly sourceNodeId: string
    readonly targetNodeId: string
  }[]
  readonly crossProjectDateRulePresets?: readonly { readonly nodeId: string }[]
}

const isPlain = ({ condition, conclusionIds, otherwise }: FlowEdge) =>
  condition === undefined && conclusionIds === undefined && otherwise !== true

const isConditional = ({ condition, conclusionIds }: FlowEdge) =>
  condition !== undefined || conclusionIds !== undefined

export const wayTo = (edges: readonly FlowEdge[], id: string) =>
  edges.filter(({ to }) => to === id)
export const wayFrom = (edges: readonly FlowEdge[], id: string) =>
  edges.filter(({ from }) => from === id)

function reach(
  start: string,
  next: (id: string) => readonly string[],
): ReadonlySet<string> {
  const found = new Set<string>()
  const open = [start]
  for (let id = open.pop(); id !== undefined; id = open.pop())
    for (const one of next(id))
      if (!found.has(one)) {
        found.add(one)
        open.push(one)
      }
  return found
}

// Every node that an item passes on some way before this one, and after it.
export const earlier = ({ edges }: Pick<NodeFlow, 'edges'>, id: string) =>
  reach(id, (one) => wayTo(edges, one).map(({ from }) => from))
export const later = ({ edges }: Pick<NodeFlow, 'edges'>, id: string) =>
  reach(id, (one) => wayFrom(edges, one).map(({ to }) => to))

// Whether every node can be drawn: an item gets to it from the start, and never twice.
export function isWhole(flow: NodeFlow) {
  const { nodes, edges, startNodeId } = flow
  const ids = new Set(nodes.map(({ id }) => id))
  const reached = later(flow, startNodeId)
  return (
    ids.has(startNodeId) &&
    edges.every(({ from, to }) => ids.has(from) && ids.has(to)) &&
    nodes.every(
      ({ id }) =>
        (id === startNodeId || reached.has(id)) && !later(flow, id).has(id),
    )
  )
}

// The first node that an item could not leave, because no condition has to hold.
export const stuckIn = ({ nodes, edges }: NodeFlow) =>
  nodes.find(({ id }) => {
    const ways = wayFrom(edges, id)
    return ways.length > 0 && ways.every(isConditional)
  })

function returnsTo(
  { returnToNodeIds, ...node }: FlowNode,
  before: ReadonlySet<string>,
): FlowNode {
  const targets = (returnToNodeIds ?? []).filter((id) => before.has(id))
  return { ...node, ...(targets.length > 0 && { returnToNodeIds: targets }) }
}

// Takes out what a change left without a meaning.
function tidy(flow: Known): NodeFlow {
  const {
    nodes,
    activityDependencies,
    scheduleRules,
    crossProjectDateRulePresets,
    ...rest
  } = flow
  const ids = new Set(nodes.map(({ id }) => id))
  // Without a condition there is no otherwise.
  const edges = flow.edges.map((edge) => {
    if (edge.otherwise !== true) return edge
    const { otherwise: _otherwise, ...plain } = edge
    return wayFrom(flow.edges, edge.from).some(isConditional) ? edge : plain
  })
  return {
    ...rest,
    edges,
    // Work goes back only to a node that it came from.
    nodes: nodes.map((node) => {
      const before = earlier({ edges }, node.id)
      return node.returnToNodeIds?.every((id) => before.has(id)) === false
        ? returnsTo(node, before)
        : node
    }),
    ...(activityDependencies && {
      activityDependencies: activityDependencies.filter(
        ({ targetNodeId, predecessorNodeId }) =>
          ids.has(targetNodeId) && ids.has(predecessorNodeId),
      ),
    }),
    ...(scheduleRules && {
      scheduleRules: scheduleRules.filter(
        ({ sourceNodeId, targetNodeId }) =>
          ids.has(sourceNodeId) && ids.has(targetNodeId),
      ),
    }),
    ...(crossProjectDateRulePresets && {
      crossProjectDateRulePresets: crossProjectDateRulePresets.filter(
        ({ nodeId }) => ids.has(nodeId),
      ),
    }),
  }
}

function withNode(flow: NodeFlow, node: FlowNode, after: string) {
  const at = flow.nodes.findIndex(({ id }) => id === after)
  return flow.nodes.toSpliced(at + 1, 0, node)
}

// The new node takes over the ways on. Those with a condition stay with the node that
// decides them.
export function insertAfter(
  flow: NodeFlow,
  after: string,
  node: FlowNode,
): NodeFlow {
  return tidy({
    ...flow,
    nodes: withNode(flow, node, after),
    edges: [
      ...flow.edges.map((edge) =>
        edge.from === after && isPlain(edge)
          ? { ...edge, from: node.id }
          : edge,
      ),
      { from: after, to: node.id },
    ],
  })
}

// People work on both nodes at the same time. An item goes on when both are done.
export function insertBeside(
  flow: NodeFlow,
  beside: string,
  node: FlowNode,
): NodeFlow {
  const { edges } = flow
  return tidy({
    ...flow,
    nodes: withNode(flow, node, beside),
    edges: [
      ...edges,
      ...wayTo(edges, beside).map((edge) => ({ ...edge, to: node.id })),
      ...wayFrom(edges, beside)
        .filter(isPlain)
        .map((edge) => ({ ...edge, from: node.id })),
    ],
  })
}

// Changes a node, what comes right before it, and when an item takes its ways on. A way
// that somebody else made or took away in the meantime stays as it is.
export function putNode(
  flow: NodeFlow,
  node: FlowNode,
  before: readonly string[],
  on: readonly FlowEdge[],
): NodeFlow {
  const ways = wayTo(flow.edges, node.id)
  return tidy({
    ...flow,
    nodes: flow.nodes.map((one) => (one.id === node.id ? node : one)),
    edges: [
      ...flow.edges
        .filter(({ from, to }) => to !== node.id || before.includes(from))
        .map((edge) =>
          edge.from === node.id
            ? (on.find(({ to }) => to === edge.to) ?? edge)
            : edge,
        ),
      ...before
        .filter((id) => ways.every(({ from }) => from !== id))
        .map((from) => ({ from, to: node.id })),
    ],
  })
}

// The start can go when one node follows it, which then is the start. A node stays when
// an item could not go on without it.
export function canDrop(flow: NodeFlow, id: string) {
  const { nodes, edges, startNodeId } = flow
  return (
    nodes.length > 1 &&
    (id !== startNodeId || wayFrom(edges, id).length === 1) &&
    (stuckIn(dropNode(flow, id)) === undefined || stuckIn(flow) !== undefined)
  )
}

// What came before the node goes on to what came after it.
export function dropNode(flow: NodeFlow, id: string): NodeFlow {
  const { edges, startNodeId } = flow
  const next = wayFrom(edges, id)
  const joined = wayTo(edges, id).flatMap((edge) =>
    next.map(({ to }) => ({ ...edge, to })),
  )
  const isSame = (one: FlowEdge) => (other: FlowEdge) =>
    one.from === other.from && one.to === other.to
  // Two ways to the same node become one. The one that asks for less stays.
  const rest = edges.filter(
    (edge) =>
      edge.from !== id &&
      edge.to !== id &&
      (!isConditional(edge) ||
        !joined.filter(isSame(edge)).some((one) => !isConditional(one))),
  )
  return tidy({
    ...flow,
    startNodeId: id === startNodeId ? (next.at(0)?.to ?? '') : startNodeId,
    nodes: flow.nodes.filter((node) => node.id !== id),
    edges: [...rest, ...joined.filter((edge) => !rest.some(isSame(edge)))],
  })
}
