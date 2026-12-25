import { useMessages } from '@aster/i18n/work-items'
import {
  useAnswer,
  useKept,
  useOnScreen,
  useRefresh,
  type Reading,
} from '@aster/platform'
import { useEffect, useEffectEvent, useState } from 'react'
import type { RecordPlace } from '../record/api'
import type { Flow, NodeAnswer, NodesApi, NodeState } from './api'
import { isDone, type Submitted } from './graph'
import { nodeRefusalText } from './texts'

const same = (flow: Flow) => flow
// After so many readings without a change, nobody has to wait any longer.
const patience = 12

type Wait = Submitted & {
  // The count of readings when the server took it. Until then it is on its way there.
  readonly since?: number
}
type Progress = {
  // Counts what was asked of the server, also when no answer came.
  readonly reads: number
  readonly waits: ReadonlyMap<string, Wait>
  // The nodes that the server moved, one after the other.
  readonly done: readonly string[]
}
const idle: Progress = { reads: 0, waits: new Map(), done: [] }

function phaseOf({ since }: Wait, reads: number) {
  if (since === undefined) return 'sending'
  return reads - since > patience ? 'late' : 'working'
}

// The flow of an item, and what a person does in it. The server takes an action first
// and carries it out later, so the flow is read again until the node moved. Several nodes
// can be on their way at the same time.
export function useNodes(api: NodesApi, place: RecordPlace, me: string) {
  const t = useMessages()
  const isOnScreen = useOnScreen()
  const refresh = useRefresh()
  const [progress, setProgress] = useState(idle)
  // An action without an answer keeps its key, so trying again never does it twice.
  const [unsure, setUnsure] = useState<
    ReadonlyMap<string, { readonly content: string; readonly key: string }>
  >(new Map())
  const { reads, waits, done } = progress
  const phases = [...waits.values()].map((wait) => phaseOf(wait, reads))
  const reading: Reading<Flow> = {
    kind: 'detail',
    name: ['nodes', place.projectId, place.recordId],
    staleTime: 0,
    read: (signal) => {
      setProgress((current) => ({ ...current, reads: current.reads + 1 }))
      return api.read(place, signal)
    },
    every: phases.includes('working')
      ? 1500
      : phases.includes('late')
        ? 10_000
        : 0,
  }
  const answer = useAnswer({ ...reading, select: same })
  const kept = useKept(reading)
  const now = answer.state === 'ready' ? answer.value : undefined
  const moved = [...waits].flatMap(([nodeId, wait]) => {
    const phase = phaseOf(wait, reads)
    const state = now?.nodes.find((one) => one.nodeId === nodeId)
    return now && phase !== 'sending' && isDone(wait, state, me, phase)
      ? [nodeId]
      : []
  })
  if (moved.length > 0)
    setProgress({
      ...progress,
      waits: new Map([...waits].filter(([nodeId]) => !moved.includes(nodeId))),
      done: [...done, ...moved],
    })
  function wait(nodeId: string, next: (reads: number) => Wait | undefined) {
    setProgress((current) => {
      const all = new Map(current.waits)
      const one = next(current.reads)
      if (one) all.set(nodeId, one)
      else all.delete(nodeId)
      return { ...current, waits: all }
    })
  }
  const refreshItem = useEffectEvent(() => {
    void refresh()
  })
  const count = done.length
  useEffect(() => {
    // The status and the fields of the item moved with the node.
    if (count > 0) refreshItem()
  }, [count])
  return {
    answer,
    // How often the server moved a node because of this person.
    turnOf: (nodeId: string) => done.filter((id) => id === nodeId).length,
    // `late`: it takes longer than usual.
    phaseOf: (nodeId: string) => {
      const one = waits.get(nodeId)
      return one && phaseOf(one, reads)
    },
    // Resolves to the reason when the server refuses.
    act: async (before: NodeState, action: NodeAnswer) => {
      const { nodeId, attempt, submissionRevision: revision } = before
      if (revision === undefined) return nodeRefusalText(t, 'stale')
      const body = { ...action, revision, attempt }
      const content = JSON.stringify(body)
      const last = unsure.get(nodeId)
      const key = last?.content === content ? last.key : api.newKey()
      const submitted = { before, action: action.action }
      wait(nodeId, () => submitted)
      const refusal = await api.act({ ...place, nodeId }, key, body)
      setUnsure((current) => {
        const next = new Map(current)
        // With any other answer the server knows the action, so the next one is new.
        if (refusal === 'failed') next.set(nodeId, { content, key })
        else next.delete(nodeId)
        return next
      })
      if (refusal !== undefined) {
        wait(nodeId, () => undefined)
        // What the person decided over is not there any more.
        if (refusal !== 'failed' && refusal !== 'invalid') await kept.refresh()
        return nodeRefusalText(t, refusal)
      }
      wait(nodeId, (since) => ({ ...submitted, since }))
      // Nobody watches the node any more, so whoever comes back reads the item again.
      void (isOnScreen() ? kept.refresh() : refresh())
      return undefined
    },
  }
}
