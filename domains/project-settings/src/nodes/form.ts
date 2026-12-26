import type { Definition, Field, FlowEdge, FlowNode, NodeFlow } from '../api'
import {
  earlier,
  insertAfter,
  insertBeside,
  isOwned,
  isWhole,
  later,
  mostEdges,
  putNode,
  stuckIn,
  wayFrom,
  wayTo,
} from './graph'
import {
  reviewIn,
  reviewProblem,
  withReview,
  type EnteredReview,
  type ReviewProblem,
} from './review'
import { decidersOf, lostWay } from './ways'

// Where the owners of a node come from.
export const allOwners = ['roles', 'scope', 'people'] as const
export type Owners = (typeof allOwners)[number]

// What a person enters about a node.
export type NodeValues = {
  readonly name: string
  readonly owners: Owners
  readonly roleIds: readonly string[]
  // Until someone changes completion or the review, they follow the same server version.
  readonly all: boolean | 'same'
  readonly milestone: boolean
  readonly duration: string
  readonly review: EnteredReview
  // The nodes right before it, and those that work can go back to.
  readonly beforeIds: readonly string[]
  readonly backIds: readonly string[]
  // What an item does after it.
  readonly ways: readonly FlowEdge[]
}

export const nodeOwners = ({ assigneeMode }: FlowNode): Owners => {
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

type Roles = readonly { readonly id: string }[]

const knownIn = (all: Roles, ids: readonly string[]) =>
  ids.filter((id) => all.some((one) => one.id === id))

export function valuesOf(
  flow: NodeFlow,
  node: FlowNode | undefined,
  roles: Roles,
): NodeValues {
  return {
    name: node?.name ?? '',
    // Nobody has to make a role before the first node.
    owners: node ? nodeOwners(node) : 'people',
    // A role that is gone has to be chosen again.
    roleIds: knownIn(roles, node?.roleIds ?? []),
    all: 'same',
    milestone: node?.milestone === true,
    duration: node?.baseDurationWorkdays?.toString() ?? '',
    review: 'same',
    beforeIds: node ? wayTo(flow.edges, node.id).map(({ from }) => from) : [],
    backIds: node?.returnToNodeIds ?? [],
    ways: node ? wayFrom(flow.edges, node.id) : [],
  }
}

export const allIn = (
  entered: NodeValues['all'],
  node: FlowNode | undefined,
) => (entered === 'same' ? node?.completion === 'all' : entered)

// A milestone is a day. Work that belongs to the node would have no place in it.
export const canBeMilestone = (node: FlowNode | undefined) =>
  node?.planDeliverables === undefined

function daysOf({
  defaultScheduleMode: _mode,
  requireActualWorkTime: _time,
  trackUnscheduled: _track,
  ...node
}: FlowNode): FlowNode {
  return node
}

function ownedBy(
  { owners, roleIds, all: entered, milestone, duration, review }: NodeValues,
  before: FlowNode,
): FlowNode {
  const {
    assigneeMode: _assigneeMode,
    assigneeDefaults,
    baseDurationWorkdays: _duration,
    milestone: _milestone,
    ...rest
  } = milestone ? daysOf(before) : before
  const all = allIn(entered, before)
  const same =
    owners === nodeOwners(before) &&
    (before.roleIds ?? []).every((id) => roleIds.includes(id))
  return {
    ...withReview(rest, reviewIn(review, before), all),
    completion: all ? 'all' : 'any',
    roleIds: owners === 'people' ? [] : roleIds,
    ...(owners !== 'roles' && {
      assigneeMode: owners === 'people' ? 'direct' : 'role_scope',
    }),
    // They choose among the same people as before.
    ...(assigneeDefaults && same && { assigneeDefaults }),
    ...(milestone && { milestone }),
    ...(!milestone &&
      duration.trim() !== '' && { baseDurationWorkdays: Number(duration) }),
  }
}

// The node as it goes into the configuration. What this form does not know stays, as long
// as it still fits.
export function nodeOf(
  values: NodeValues,
  before: FlowNode | undefined,
  newId: () => string,
): FlowNode {
  const { returnToNodeIds: _returns, ...node }: FlowNode = {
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

// The node that somebody changes, or the place where a new one goes.
export type NodeTarget =
  | { readonly node: FlowNode }
  | { readonly side: 'after' | 'beside'; readonly of: FlowNode }

// The ways on, each with the rule that somebody chose. One that somebody else made in the
// meantime keeps its own.
export const waysOn = (flow: NodeFlow, id: string, { ways }: NodeValues) =>
  wayFrom(flow.edges, id).map(
    (edge) => ways.find(({ to }) => to === edge.to) ?? edge,
  )

function changed(
  flow: NodeFlow,
  target: NodeTarget,
  values: NodeValues,
  newId: () => string,
): NodeFlow {
  if ('of' in target) {
    const insert = target.side === 'after' ? insertAfter : insertBeside
    return insert(flow, target.of.id, nodeOf(values, undefined, newId))
  }
  const { id } = target.node
  return putNode(
    flow,
    nodeOf(
      values,
      flow.nodes.find((one) => one.id === id),
      newId,
    ),
    id === flow.startNodeId ? [] : values.beforeIds,
    waysOn(flow, id, values),
  )
}

export type NodeProblem =
  | {
      readonly kind:
        | 'roles'
        | 'before'
        | 'beforeGone'
        | 'broken'
        | 'edges'
        | 'gone'
        | 'duration'
        | 'milestone'
    }
  | { readonly kind: 'review'; readonly reason: ReviewProblem }
  | { readonly kind: 'placeGone'; readonly name: string }
  // An item could not leave this node any more.
  | { readonly kind: 'stuck'; readonly name: string }
  // What decides about the way to this node is gone.
  | { readonly kind: 'lost'; readonly nodeId: string }

// What the newest definition says about the choices in the form.
export type NodeChoices = {
  // Those that can decide about a way.
  readonly fields: readonly Field[]
  readonly roles: Roles
}

// Nobody can own a node through a role that is gone.
const known = (values: NodeValues, { roles }: NodeChoices): NodeValues => ({
  ...values,
  roleIds: knownIn(roles, values.roleIds),
})

export function problemOf(
  flow: NodeFlow,
  target: NodeTarget,
  entered: NodeValues,
  choices: NodeChoices,
): NodeProblem | undefined {
  const values = known(entered, choices)
  const isNew = 'of' in target
  const { id, name } = isNew ? target.of : target.node
  const node = flow.nodes.find((one) => one.id === id)
  if (!node) return isNew ? { kind: 'placeGone', name } : { kind: 'gone' }
  if (
    (isNew || isOwned(node)) &&
    values.owners !== 'people' &&
    values.roleIds.length === 0
  )
    return { kind: 'roles' }
  if (!isNew && id !== flow.startNodeId) {
    if (values.beforeIds.length === 0) return { kind: 'before' }
    const places = placesOf(flow, id, values.beforeIds).before
    if (knownIn(places, values.beforeIds).length < values.beforeIds.length)
      return { kind: 'beforeGone' }
  }
  const before = isNew ? undefined : node
  const owned = isOwned(before)
  const review = reviewIn(owned ? values.review : 'same', before)
  const lost = isNew
    ? undefined
    : lostWay(waysOn(flow, id, values), choices.fields, review)
  if (lost) return { kind: 'lost', nodeId: lost.to }
  if (owned) {
    if (values.milestone && !canBeMilestone(before))
      return { kind: 'milestone' }
    const days = values.duration.trim()
    if (
      !values.milestone &&
      days !== '' &&
      (!/^\d+$/.test(days) || Number(days) < 1 || Number(days) > 366)
    )
      return { kind: 'duration' }
    const reason = reviewProblem(review, allIn(values.all, before))
    if (reason !== undefined) return { kind: 'review', reason }
  }
  // No node has an empty id.
  const next = changed(flow, target, values, () => '')
  if (!isWhole(next)) return { kind: 'broken' }
  if (next.edges.length > mostEdges) return { kind: 'edges' }
  const stuck = stuckIn(next)
  // Whoever did not make it cannot be asked to change it here.
  return stuck && !stuckIn(flow)
    ? { kind: 'stuck', name: stuck.name }
    : undefined
}

// Puts what somebody entered into the newest nodes. `undefined`: it no longer fits there.
export function putValues(
  definition: Definition,
  workflowId: string,
  target: NodeTarget,
  values: NodeValues,
  newId: () => string,
): Definition | undefined {
  const flow = definition.workflows.find(
    ({ id }) => id === workflowId,
  )?.nodeFlow
  const choices = {
    fields: decidersOf(definition, workflowId),
    roles: definition.roles,
  }
  if (!flow || problemOf(flow, target, values, choices)) return undefined
  return withFlow(definition, workflowId, () =>
    changed(flow, target, known(values, choices), newId),
  )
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
