import { useMessages } from '@aster/i18n'
import { useAnswer, useKept, useRefresh, type Reading } from '@aster/platform'
import { useEffect, useEffectEvent, useState } from 'react'
import type { RecordPlace } from '../record/api'
import type { Flow, NodeAnswer, NodesApi, NodeState } from './api'
import { hasMoved } from './graph'
import { nodeRefusalText } from './texts'

type Read = { readonly flow: Flow; readonly number: number }
const same = (value: Read) => value
// After so many readings without a change, nobody has to wait any longer.
const patience = 12

function createCounter() {
  let count = 0
  return () => (count += 1)
}

// The flow of an item, and what a person does in it. The server takes an action first
// and carries it out later, so the flow is read again until something moved.
export function useNodes(api: NodesApi, place: RecordPlace) {
  const t = useMessages()
  const refresh = useRefresh()
  const [next] = useState(createCounter)
  const [taken, setTaken] = useState<{
    readonly before: NodeState
    readonly since: number
  }>()
  // The same action keeps its key, so trying again never does it twice.
  const [sent, setSent] = useState<{ content: string; key: string }>()
  const [moves, setMoves] = useState(0)
  const [late, setLate] = useState(false)
  const reading: Reading<Read> = {
    kind: 'detail',
    name: ['nodes', place.projectId, place.recordId],
    staleTime: 0,
    read: async (signal) => ({
      flow: await api.read(place, signal),
      // Tells one reading from the next, also when nothing changed.
      number: next(),
    }),
    every: taken ? (late ? 10_000 : 1500) : 0,
  }
  const answer = useAnswer({ ...reading, select: same })
  const kept = useKept(reading)
  const now = answer.state === 'ready' ? answer.value : undefined
  if (taken && now && now.number > taken.since) {
    const { before, since } = taken
    if (
      hasMoved(
        before,
        now.flow.nodes.find(({ nodeId }) => nodeId === before.nodeId),
      )
    ) {
      setTaken(undefined)
      setLate(false)
      setMoves(moves + 1)
    } else if (!late && now.number - since > patience) setLate(true)
  }
  const refreshItem = useEffectEvent(() => {
    void refresh()
  })
  useEffect(() => {
    // The status and the fields of the item moved with the node.
    if (moves > 0) refreshItem()
  }, [moves])
  return {
    answer,
    // Counts what the server carried out.
    moves,
    // The node whose action is on its way. `late`: it takes longer than usual.
    waiting: taken && { nodeId: taken.before.nodeId, late },
    // Resolves to the reason when the server refuses.
    act: async (state: NodeState, action: NodeAnswer) => {
      const { nodeId, attempt, submissionRevision: revision } = state
      if (revision === undefined) return nodeRefusalText(t, 'stale')
      const body = { ...action, revision, attempt }
      const content = JSON.stringify([nodeId, body])
      const key = sent?.content === content ? sent.key : api.newKey()
      setSent({ content, key })
      const refusal = await api.act({ ...place, nodeId }, key, body)
      if (refusal !== undefined) {
        // What the person decided over is not there any more.
        if (refusal !== 'failed' && refusal !== 'invalid') await kept.refresh()
        return nodeRefusalText(t, refusal)
      }
      setLate(false)
      setTaken({ before: state, since: kept.get()?.number ?? 0 })
      void kept.refresh()
      return undefined
    },
  }
}
