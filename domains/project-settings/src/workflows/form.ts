import type { Definition, Move, Status, Workflow } from '../api'
import { nameProblem } from '../limits'
import { keyOf } from '../new-key'
import { typesWith } from './edit'
import { freeMoves, isFree, mostMoves, movesAmong, unreachable } from './moves'

// What a person enters about a workflow.
export type WorkflowValues = {
  readonly name: string
  readonly typeIds: readonly string[]
  readonly statuses: readonly Status[]
  readonly initialId: string
  // Every status can follow every other, also those that come later.
  readonly free: boolean
  readonly moves: readonly Move[]
}

export function valuesOf(
  definition: Definition,
  workflow: Workflow | undefined,
  // Those of a new workflow.
  fresh: readonly Status[],
): WorkflowValues {
  if (!workflow)
    return {
      name: '',
      typeIds: [],
      statuses: fresh,
      initialId: fresh.at(0)?.id ?? '',
      free: true,
      moves: [],
    }
  const { name, statuses, transitions, initialStatusId } = workflow
  return {
    name,
    typeIds: typesWith(definition, workflow.id).map(({ id }) => id),
    statuses,
    initialId: initialStatusId,
    free: isFree(statuses, transitions),
    moves: transitions,
  }
}

// A status that goes takes its ways along. If items started there, the first one follows.
export function withStatuses(
  values: WorkflowValues,
  statuses: readonly Status[],
): WorkflowValues {
  return {
    ...values,
    statuses,
    moves: movesAmong(statuses, values.moves),
    initialId: statuses.some(({ id }) => id === values.initialId)
      ? values.initialId
      : (statuses.at(0)?.id ?? ''),
  }
}

// Whoever limits the ways starts with all of them.
export function withFree(values: WorkflowValues, free: boolean) {
  return { ...values, free, moves: movesOf({ ...values, free: true }) }
}

export const movesOf = ({ statuses, moves, free }: WorkflowValues) =>
  free ? freeMoves(statuses, moves) : moves

export type WorkflowProblem = 'name' | 'status' | 'unreachable' | 'moves'

export function problemsOf(
  values: WorkflowValues,
): ReadonlySet<WorkflowProblem> {
  const { name, statuses, initialId } = values
  const moves = movesOf(values)
  const problems = new Set<WorkflowProblem>()
  if (nameProblem(name)) problems.add('name')
  if (statuses.some((status) => nameProblem(status.name)))
    problems.add('status')
  if (moves.length > mostMoves) problems.add('moves')
  else if (unreachable(statuses, moves, initialId).length > 0)
    problems.add('unreachable')
  return problems
}

// Only a status that ends the work can send items to the archive, and no item starts there.
function statusOf(
  { archiveOnEnter, ...status }: Status,
  initialId: string,
): Status {
  return {
    ...status,
    name: status.name.trim(),
    ...(archiveOnEnter !== undefined &&
      status.category === 'done' &&
      status.id !== initialId && { archiveOnEnter }),
  }
}

// The workflow as it goes into the configuration. What this form does not know stays.
export function workflowOf(
  values: WorkflowValues,
  before: Workflow | undefined,
  newId: () => string,
): Workflow {
  const name = values.name.trim()
  // The nodes say everything else.
  if (before?.nodeFlow) return { ...before, name }
  const id = before?.id ?? newId()
  return {
    ...(before ?? { id, key: keyOf('workflow', id) }),
    name,
    initialStatusId: values.initialId,
    statuses: values.statuses.map((status) =>
      statusOf(status, values.initialId),
    ),
    transitions: movesOf(values),
  }
}
