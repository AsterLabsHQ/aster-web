import type { Definition, Move, Status, Workflow } from '../api'
import { same } from '../changes'
import { savedColor, savedColors, withColor } from '../colors'
import { nameProblem } from '../limits'
import { firstFlow } from '../nodes/first-flow'
import { keyOf } from '../new-key'
import { typesWith } from './edit'
import { freeMoves, isFree, mostMoves, movesAmong, unreachable } from './moves'

// What a person enters about a workflow.
export type WorkflowValues = {
  readonly opened?: Workflow
  readonly name: string
  readonly typeIds: readonly string[]
  readonly statuses: readonly Status[]
  // Those that a new workflow starts with. Whoever lets nodes move an item gets these.
  readonly fresh: readonly Status[]
  readonly initialId: string
  // Every status can follow every other, also those that come later.
  readonly free: boolean
  readonly moves: readonly Move[]
  // People finish its nodes, and that moves the status on.
  readonly nodes: boolean
}

// The server says in two ways that everybody may make a move. A role that is gone leaves the
// move without anybody, so the person has to choose again.
function knownRoles({ roles }: Definition, move: Move): Move {
  const { roleIds, ...open } = move
  if (!roleIds) return move
  if (roleIds.length === 0) return open
  const known = roleIds.filter((id) => roles.some((role) => role.id === id))
  return known.length === roleIds.length ? move : { ...move, roleIds: known }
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
      fresh,
      initialId: fresh.at(0)?.id ?? '',
      free: true,
      moves: [],
      nodes: false,
    }
  const { name, statuses, transitions, initialStatusId, nodeFlow } = workflow
  return {
    opened: workflow,
    name,
    typeIds: typesWith(definition, workflow.id).map(({ id }) => id),
    statuses,
    initialId: statuses.some(({ id }) => id === initialStatusId)
      ? initialStatusId
      : '',
    free: isFree(statuses, transitions),
    moves: transitions.map((move) => knownRoles(definition, move)),
    nodes: nodeFlow !== undefined,
    fresh,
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
    fresh: values.fresh.map((item) => {
      const status = statuses.find(({ id }) => id === item.id)
      return status ? withColor(item, status.color) : item
    }),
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

export type WorkflowProblem =
  'status' | 'initial' | 'unreachable' | 'moves' | 'limits'

export function problemsOf(
  values: WorkflowValues,
): ReadonlySet<WorkflowProblem> {
  const { statuses, initialId, nodes } = values
  // Node workflows have fixed statuses. Only their colors can change.
  if (nodes) return new Set()
  const moves = movesOf(values)
  const hasInitial = statuses.some(({ id }) => id === initialId)
  const problems = new Set<WorkflowProblem>()
  if (
    statuses.length === 0 ||
    statuses.some((status) => nameProblem(status.name))
  )
    problems.add('status')
  if (!hasInitial) problems.add('initial')
  if (moves.some(({ roleIds }) => roleIds?.length === 0)) problems.add('limits')
  if (moves.length > mostMoves) problems.add('moves')
  else if (hasInitial && unreachable(statuses, moves, initialId).length > 0)
    problems.add('unreachable')
  return problems
}

// Only a status that ends the work can send items to the archive, and no item starts there.
function statusOf(
  status: Status,
  opened: Status | undefined,
  before: Status | undefined,
  initialId: string,
): Status {
  const { archiveOnEnter, ...rest } = withColor(
    before ?? status,
    savedColor(opened, status, before),
  )
  const category =
    before && opened?.category === status.category
      ? before.category
      : status.category
  return {
    ...rest,
    id: status.id,
    name:
      before && opened?.name === status.name ? before.name : status.name.trim(),
    category,
    ...(archiveOnEnter !== undefined &&
      category === 'done' &&
      status.id !== initialId && { archiveOnEnter }),
  }
}

function moveOf({ from, to, roleIds }: Move, before: Move | undefined): Move {
  const { roleIds: _roles, ...rest } = before ?? { from, to }
  return {
    ...rest,
    from,
    to,
    ...(roleIds !== undefined && { roleIds }),
  }
}

// The workflow as it goes into the configuration. What this form does not know stays.
export function workflowOf(
  values: WorkflowValues,
  before: Workflow | undefined,
  newId: () => string,
  // Of the first node.
  firstNode: string,
): Workflow {
  const name =
    before && values.opened?.name === values.name
      ? before.name
      : values.name.trim()
  if (before?.nodeFlow)
    return {
      ...before,
      name,
      statuses: savedColors(
        values.opened?.statuses,
        values.statuses,
        before.statuses,
      ),
    }
  const id = before?.id ?? newId()
  const start = before ?? { id, key: keyOf('workflow', id) }
  if (values.nodes) {
    const statuses = values.fresh
    return {
      ...start,
      name,
      initialStatusId: statuses.at(0)?.id ?? '',
      statuses,
      transitions: [],
      nodeFlow: firstFlow(statuses, firstNode, newId),
    }
  }
  const initialStatusId =
    before && values.opened?.initialStatusId === values.initialId
      ? before.initialStatusId
      : values.initialId
  const moves = movesOf(values)
  return {
    ...start,
    name,
    initialStatusId,
    statuses: values.statuses.map((status) =>
      statusOf(
        status,
        values.opened?.statuses.find((one) => one.id === status.id),
        before?.statuses.find((one) => one.id === status.id),
        initialStatusId,
      ),
    ),
    transitions:
      before && same(moves, values.opened?.transitions)
        ? before.transitions
        : moves.map((move) =>
            moveOf(
              move,
              before?.transitions.find(
                (one) => one.from === move.from && one.to === move.to,
              ),
            ),
          ),
  }
}
