import type { Flow, NodeDefinition, NodeState } from './api'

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

// The node that a person wants to see first: their own turn, then what goes on, then
// what waits, and the last one of an item that is done.
export function nextStep(steps: readonly FlowStep[]) {
  return (
    steps.find(({ state }) => state.canSubmit === true) ??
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

// Whether the server did something with a node since then.
export function hasMoved(before: NodeState, now: NodeState | undefined) {
  return (
    now?.attempt !== before.attempt ||
    now.state !== before.state ||
    now.submissionRevision !== before.submissionRevision ||
    now.confirmedMemberIds.length !== before.confirmedMemberIds.length
  )
}

// Why the item came back to a node, for as long as somebody works on it.
export function returnTo({ attempts }: Flow, { nodeId, state }: NodeState) {
  if (state !== 'active') return undefined
  return attempts
    .filter(
      (one) =>
        one.returnTargetNodeId === nodeId && one.returnReason !== undefined,
    )
    .toSorted((first, second) =>
      (second.closedAt ?? '').localeCompare(first.closedAt ?? ''),
    )
    .at(0)
}
