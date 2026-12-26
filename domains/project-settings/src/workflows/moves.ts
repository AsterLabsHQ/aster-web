import type { Move, Status } from '../api'

// The ways from one status to another. A way that stays keeps everything that the server
// knows about it, such as who may take it.
type Moves = readonly Move[]
type Statuses = readonly Pick<Status, 'id'>[]

// The server takes no more.
export const mostMoves = 500

const between = (moves: Moves, from: string, to: string) =>
  moves.some((move) => move.from === from && move.to === to)

const allPairs = (statuses: Statuses): Moves =>
  statuses.flatMap(({ id: from }) =>
    statuses
      .filter(({ id }) => id !== from)
      .map(({ id: to }) => ({ from, to })),
  )

export const isFree = (statuses: Statuses, moves: Moves) =>
  allPairs(statuses).every(({ from, to }) => between(moves, from, to))

// Only the ways between these.
export function movesAmong(statuses: Statuses, moves: Moves): Moves {
  const ids = new Set(statuses.map(({ id }) => id))
  return moves.filter(({ from, to }) => ids.has(from) && ids.has(to))
}

// Every status can follow every other.
export const freeMoves = (statuses: Statuses, moves: Moves): Moves => [
  ...movesAmong(statuses, moves),
  ...allPairs(statuses).filter(({ from, to }) => !between(moves, from, to)),
]

export const targetsOf = (moves: Moves, statusId: string) =>
  moves.filter(({ from }) => from === statusId).map(({ to }) => to)

// Leads from this status to exactly these.
export const leadTo = (
  moves: Moves,
  from: string,
  targets: readonly string[],
): Moves => [
  ...moves.filter((move) => move.from !== from || targets.includes(move.to)),
  ...targets
    .filter((to) => !between(moves, from, to))
    .map((to) => ({ from, to })),
]

export const keyOfMove = ({ from, to }: Move) => from + '>' + to

export const isLimited = ({ roleIds }: Move) => roleIds !== undefined

// Leaves exactly these moves to some people. Who they are comes next.
export const limit = (moves: Moves, keys: readonly string[]): Moves =>
  moves.map((move) => {
    const { roleIds, ...open } = move
    if (!keys.includes(keyOfMove(move))) return open
    return roleIds ? move : { ...move, roleIds: [] }
  })

export const letRoles = (
  moves: Moves,
  key: string,
  roleIds: readonly string[],
): Moves =>
  moves.map((move) => (keyOfMove(move) === key ? { ...move, roleIds } : move))

// The statuses that no item can get to. The server refuses to publish them.
export function unreachable<One extends Pick<Status, 'id'>>(
  statuses: readonly One[],
  moves: Moves,
  initialId: string,
): readonly One[] {
  const reached = new Set([initialId])
  // A set also gives out what comes in meanwhile.
  for (const id of reached)
    for (const target of targetsOf(moves, id)) reached.add(target)
  return statuses.filter(({ id }) => !reached.has(id))
}
