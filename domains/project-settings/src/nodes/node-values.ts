import type { FlowEdge, FlowNode } from '../api'
import { isOwned } from './graph'
import { reviewIn, withReview, type EnteredReview } from './review'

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
  // An untouched message follows the latest draft during a conflict.
  readonly originalTip: string
  readonly tip: string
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
  {
    owners,
    roleIds,
    all: entered,
    milestone,
    duration,
    review,
    originalTip,
    tip,
  }: NodeValues,
  before: FlowNode,
): FlowNode {
  const {
    completionTips,
    assigneeMode: _assigneeMode,
    assigneeDefaults,
    baseDurationWorkdays: _duration,
    milestone: _milestone,
    ...rest
  } = milestone ? daysOf(before) : before
  const message = tip === originalTip ? completionTips : tip.trim()
  const all = allIn(entered, before)
  const same =
    owners === nodeOwners(before) &&
    (before.roleIds ?? []).every((id) => roleIds.includes(id))
  return {
    ...withReview(rest, reviewIn(review, before), all),
    ...(message !== undefined && message !== '' && { completionTips: message }),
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
