import type { Flow, NodeAnswer, NodeDefinition, NodeState } from './api'

export type FlowStep = {
  readonly definition: NodeDefinition
  readonly state: NodeState
}

// The nodes in the order of the project, each with where the item is.
export function stepsOf({ definitions, nodes }: Flow): readonly FlowStep[] {
  return definitions.flatMap((definition) => {
    const state = nodes.find(({ nodeId }) => nodeId === definition.id)
    return state ? { definition, state } : []
  })
}

// Whether this person had their say. A review that failed asks them again.
export function hasConfirmed(
  { confirmedMemberIds, conclusion }: NodeState,
  me: string,
) {
  return confirmedMemberIds.includes(me) && conclusion?.blocked !== true
}

// The node that a person wants to see first: their own turn, then what goes on, then
// what waits, and the last one of an item that is done.
export function nextStep(steps: readonly FlowStep[], me: string) {
  return (
    steps.find(
      ({ state }) => state.canSubmit === true && !hasConfirmed(state, me),
    ) ??
    steps.find(({ state }) => state.state === 'active') ??
    steps.find(({ state }) => state.state === 'waiting') ??
    steps.at(-1)
  )
}

export function needsAll({ completion }: NodeDefinition) {
  return completion === 'all'
}

// Whether the next confirmation ends the node. Only that one carries the form.
export function endsWithNext(
  { definition, state }: FlowStep,
  me: string,
): boolean {
  if (!needsAll(definition)) return true
  const confirmed = new Set([...state.confirmedMemberIds, me])
  return (state.assigneeIds ?? []).every((id) => confirmed.has(id))
}

export type Submitted = {
  readonly before: NodeState
  readonly action: NodeAnswer['action']
}

// Whether the server carried out what this person sent. Other owners can confirm the same
// node meanwhile, which says nothing about it.
export function isDone(
  { before, action }: Submitted,
  now: NodeState | undefined,
  me: string,
  phase: 'working' | 'late',
) {
  if (now?.attempt !== before.attempt || now.state !== before.state) return true
  if (now.submissionRevision === before.submissionRevision) return false
  // After so long, any change is a reason to look at the node again.
  if (phase === 'late') return true
  switch (action) {
    case 'confirm':
      return now.confirmedMemberIds.includes(me)
    case 'override_confirm':
      return now.conclusion !== undefined
    case 'return':
      return false
  }
}

// Only an accepted action on the same attempt can produce a notice.
// A vote, a return and a completion observed on opening are not receipts.
export function completionNotice(
  { before, action }: Submitted,
  flow: Flow,
  me: string,
) {
  const { nodeId, attempt } = before
  const state = flow.nodes.find((one) => one.nodeId === nodeId)
  if (
    action === 'return' ||
    before.state !== 'active' ||
    state?.attempt !== attempt ||
    state.state !== 'completed' ||
    (action === 'confirm' && !hasConfirmed(state, me))
  )
    return
  const node = flow.definitions.find(({ id }) => id === nodeId)
  if (
    node?.completionTips === undefined ||
    node.completionTips.trim() === '' ||
    node.completion === 'automatic'
  )
    return
  if (
    action === 'confirm' &&
    !endsWithNext({ definition: node, state: before }, me)
  )
    return
  return { nodeId, attempt, name: node.name, message: node.completionTips }
}

export type Completion = NonNullable<ReturnType<typeof completionNotice>>

const timeOf = (moment = '') => Date.parse(moment) || 0

// Why the item came back to a node, for as long as somebody works on it.
export function returnTo(
  { attempts }: Flow,
  { nodeId, state, attempt }: NodeState,
) {
  if (state !== 'active') return undefined
  // What came before the node ended for the last time is settled.
  const settled = Math.max(
    0,
    ...attempts
      .filter((one) => one.nodeId === nodeId && one.attempt < attempt)
      .map(({ closedAt }) => timeOf(closedAt)),
  )
  return attempts
    .filter(
      ({ returnTargetNodeId, returnReason, closedAt }) =>
        returnTargetNodeId === nodeId &&
        returnReason !== undefined &&
        timeOf(closedAt) >= settled,
    )
    .toSorted(
      (first, second) => timeOf(second.closedAt) - timeOf(first.closedAt),
    )
    .at(0)
}
