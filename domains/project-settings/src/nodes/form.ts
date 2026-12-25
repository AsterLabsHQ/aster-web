import type { Definition, FlowNode, NodeFlow, Role, Workflow } from '../api'
import { typesWith } from '../workflows/edit'
import { earlier, later, stuckIn, putNode, wayTo } from './graph'

// Where the owners of a node come from.
export const allOwners = ['roles', 'scope', 'people'] as const
export type Owners = (typeof allOwners)[number]

// What a person enters about a node.
export type NodeValues = {
  readonly name: string
  readonly owners: Owners
  readonly roleIds: readonly string[]
  // All of them have to say that it is done.
  readonly all: boolean
  readonly milestone: boolean
  // The nodes right before it, and those that work can go back to.
  readonly beforeIds: readonly string[]
  readonly backIds: readonly string[]
}

const ownersOf = ({ assigneeMode }: FlowNode): Owners => {
  switch (assigneeMode ?? '') {
    case 'direct':
      return 'people'
    case 'role_scope':
      return 'scope'
    case 'role_linked':
    case '':
      return 'roles'
  }
}

export function valuesOf(
  flow: NodeFlow,
  node: FlowNode | undefined,
): NodeValues {
  return {
    name: node?.name ?? '',
    // Nobody has to make a role before the first node.
    owners: node ? ownersOf(node) : 'people',
    roleIds: node?.roleIds ?? [],
    all: node?.completion === 'all',
    milestone: node?.milestone === true,
    beforeIds: node ? wayTo(flow.edges, node.id).map(({ from }) => from) : [],
    backIds: node?.returnToNodeIds ?? [],
  }
}

// Nobody owns such a node, or the project says it for several nodes at once.
export const isOwned = (node: FlowNode | undefined) =>
  node?.completion !== 'automatic' && node?.resourceId === undefined

// What the server keeps for a node beside what the form knows.
type Kept = FlowNode & {
  readonly assigneeDefaults?: object
  readonly baseDurationWorkdays?: number
  readonly defaultScheduleMode?: string
  readonly requireActualWorkTime?: boolean
  readonly trackUnscheduled?: boolean
  readonly planDeliverables?: object
  readonly conclusion?: object
}

// A milestone is a day. Work that belongs to the node would have no place in it.
export const canBeMilestone = (node: Kept | undefined) =>
  node?.planDeliverables === undefined

// How the owners of a review come to a conclusion depends on how many of them there are.
export const hasConclusion = (node: Kept | undefined) =>
  node?.conclusion !== undefined

function daysOf({
  baseDurationWorkdays: _duration,
  defaultScheduleMode: _mode,
  requireActualWorkTime: _time,
  trackUnscheduled: _track,
  ...node
}: Kept): Kept {
  return node
}

function ownedBy(
  { owners, roleIds, all, milestone }: NodeValues,
  before: Kept,
): Kept {
  const {
    assigneeMode: _assigneeMode,
    assigneeDefaults,
    milestone: _milestone,
    ...rest
  } = milestone ? daysOf(before) : before
  const same =
    owners === ownersOf(before) &&
    (before.roleIds ?? []).every((id) => roleIds.includes(id))
  return {
    ...rest,
    completion: all ? 'all' : 'any',
    roleIds: owners === 'people' ? [] : roleIds,
    ...(owners !== 'roles' && {
      assigneeMode: owners === 'people' ? 'direct' : 'role_scope',
    }),
    // They choose among the same people as before.
    ...(assigneeDefaults && same && { assigneeDefaults }),
    ...(milestone && { milestone }),
  }
}

// The node as it goes into the configuration. What this form does not know stays, as long
// as it still fits.
export function nodeOf(
  values: NodeValues,
  before: FlowNode | undefined,
  newId: () => string,
): FlowNode {
  const { returnToNodeIds: _returns, ...node }: Kept = {
    ...(before ?? { id: newId() }),
    name: values.name.trim(),
  }
  return {
    ...(isOwned(before) ? ownedBy(values, node) : node),
    ...(values.backIds.length > 0 && { returnToNodeIds: values.backIds }),
  }
}

// The nodes that can stand right before this one, and those that work can go back to with
// the ones that somebody chose.
export function placesOf(
  flow: NodeFlow,
  id: string,
  beforeIds: readonly string[],
) {
  const after = later(flow, id)
  const back = new Set(beforeIds.flatMap((one) => [one, ...earlier(flow, one)]))
  return {
    before: flow.nodes.filter((node) => node.id !== id && !after.has(node.id)),
    back: flow.nodes.filter((node) => back.has(node.id)),
  }
}

// An item has these roles only when its type has them.
export function rolesFor(
  definition: Definition,
  workflowId: string,
  chosen: readonly string[],
): readonly Role[] {
  const types = typesWith(definition, workflowId)
  return definition.roles.filter(
    ({ id }) =>
      chosen.includes(id) || types.every(({ roleIds }) => roleIds.includes(id)),
  )
}

export type NodeProblem =
  | { readonly kind: 'roles' | 'before' }
  // An item could not leave this node any more.
  | { readonly kind: 'stuck'; readonly name: string }

export function problemOf(
  flow: NodeFlow,
  node: FlowNode | undefined,
  values: NodeValues,
): NodeProblem | undefined {
  if (
    isOwned(node) &&
    values.owners !== 'people' &&
    values.roleIds.length === 0
  )
    return { kind: 'roles' }
  if (!node || node.id === flow.startNodeId) return undefined
  if (values.beforeIds.length === 0) return { kind: 'before' }
  const next = putNode(flow, node, values.beforeIds)
  const stuck = stuckIn(next)
  // Whoever did not make it cannot be asked to change it here.
  return stuck && !stuckIn(flow)
    ? { kind: 'stuck', name: stuck.name }
    : undefined
}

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

// Changes the nodes of one workflow in the newest definition.
export function withFlow(
  definition: Definition,
  workflowId: string,
  change: (flow: NodeFlow) => NodeFlow,
): Definition {
  return {
    ...definition,
    workflows: definition.workflows.map((workflow) =>
      workflow.id === workflowId && workflow.nodeFlow
        ? { ...workflow, nodeFlow: change(workflow.nodeFlow) }
        : workflow,
    ),
  }
}
