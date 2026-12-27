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
import type { Completion } from './graph'
import { advance, idle, phaseOf, type Wait } from './progress'
import { nodeRefusalText } from './texts'

const same = (flow: Flow) => flow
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
  const { reads, waits, turns, count, notices } = progress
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
  if (now) {
    const next = advance(progress, now, me)
    if (next !== progress) setProgress(next)
  }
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
  useEffect(() => {
    // The status and the fields of the item moved with the node.
    if (count > 0) refreshItem()
  }, [count])
  return {
    answer,
    // How often the server moved a node because of this person.
    turnOf: (nodeId: string) => turns.get(nodeId) ?? 0,
    notices,
    dismiss: (notice: Completion) => {
      setProgress((current) => ({
        ...current,
        notices: current.notices.filter((one) => one !== notice),
      }))
    },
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
