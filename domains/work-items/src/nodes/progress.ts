import type { Flow } from './api'
import {
  completionNotice,
  isDone,
  type Completion,
  type Submitted,
} from './graph'

const patience = 12

export type Wait = Submitted & {
  // The count of readings when the server took it. Until then it is on its way there.
  readonly since?: number
}
type Progress = {
  // Counts what was asked of the server, also when no answer came.
  readonly reads: number
  readonly waits: ReadonlyMap<string, Wait>
  // The nodes that the server moved, one after the other.
  readonly turns: ReadonlyMap<string, number>
  readonly count: number
  readonly notices: readonly Completion[]
}
export const idle: Progress = {
  reads: 0,
  waits: new Map(),
  turns: new Map(),
  count: 0,
  notices: [],
}

export function phaseOf({ since }: Wait, reads: number) {
  if (since === undefined) return 'sending'
  return reads - since > patience ? 'late' : 'working'
}

// Consuming the wait and adding its notice are one state change. Further reads
// of the same completion cannot show it again, including after dismissal.
export function advance(progress: Progress, flow: Flow, me: string): Progress {
  const { waits, reads, count } = progress
  if (waits.size === 0) return progress
  const pending = new Map(waits)
  const turns = new Map(progress.turns)
  const notices = [...progress.notices]
  for (const [nodeId, wait] of waits) {
    const phase = phaseOf(wait, reads)
    const state = flow.nodes.find((one) => one.nodeId === nodeId)
    if (phase === 'sending' || !isDone(wait, state, me, phase)) continue
    pending.delete(nodeId)
    turns.set(nodeId, (turns.get(nodeId) ?? 0) + 1)
    const notice = completionNotice(wait, flow, me)
    if (notice) notices.push(notice)
  }
  const moved = waits.size - pending.size
  return moved === 0
    ? progress
    : { reads, count: count + moved, turns, waits: pending, notices }
}
