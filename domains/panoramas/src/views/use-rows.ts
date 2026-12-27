import { useAnswer, usePages, type CancellationSignal } from '@aster/platform'
import { useEffect, useEffectEvent, useState } from 'react'
import type { PanoramaApi, PanoramaQuery, Refusal } from '../data/api'
import { identity } from '../data/readings'
import {
  checkPart,
  layoutOf,
  partOf,
  windowOf,
  type Part,
  type Range,
} from './pages'

export function useRows(
  api: PanoramaApi,
  id: string,
  revision: string,
  input: PanoramaQuery,
) {
  const [generation, restart] = useState(0)
  const [range, setRange] = useState<Range>({ start: 0, end: 0 })
  const name = ['panorama', id, revision, input, generation]
  async function read(cursor: string | undefined, signal: CancellationSignal) {
    const query = cursor === undefined ? input : { ...input, cursor }
    const answer = await api.query(id, query, signal)
    if (answer === 'failed') throw Error('PANORAMA_READ')
    return partOf(answer, cursor)
  }
  const pages = usePages({ kind: 'window', name, read, staleTime: 0 })
  const { answer, more } = pages
  const parts = answer.state === 'ready' ? answer.value : []
  const [layout, setLayout] = useState(() => layoutOf(parts))
  const nextLayout = layoutOf(parts, layout)
  if (nextLayout !== layout) setLayout(nextLayout)
  const result = windowOf(parts, range)
  const { missing, drop } = result
  async function back(
    signal: CancellationSignal,
  ): Promise<readonly Part[] | Refusal> {
    const fresh: Part[] = []
    for (const previous of missing) {
      const next = await read(previous.cursor, signal)
      const stale = checkPart(previous, next)
      if (stale) return stale
      fresh.push(next)
    }
    return fresh
  }
  const refill = useAnswer({
    kind: 'preview',
    name: [
      ...name,
      'back',
      result.revision,
      missing.map((part) => part.cursor),
    ],
    staleTime: Infinity,
    read: back,
    select: identity,
  })
  const received = refill.state === 'ready' ? refill.value : undefined
  const apply = useEffectEvent(() => {
    if (
      drop.size === 0 &&
      (missing.length === 0 ||
        received === undefined ||
        typeof received === 'string')
    )
      return
    const fresh = typeof received === 'string' ? [] : received
    pages.change((part) => {
      if (drop.has(part)) return { ...part, items: undefined }
      if (part.items) return part
      return fresh?.find((one) => one.cursor === part.cursor) ?? part
    })
  })
  useEffect(() => {
    apply()
  }, [received, answer, range])
  const ask = useEffectEvent(() => {
    more?.onLoad()
  })
  const atEnd = range.end >= result.ids.length
  const load =
    more !== undefined &&
    !more.busy &&
    !more.failed &&
    !pages.refreshing &&
    atEnd
  useEffect(() => {
    if (load) ask()
  }, [load, parts.length])
  const refusal =
    result.refusal ?? (typeof received === 'string' ? received : undefined)
  // A rejected next cursor invalidates every page of the old result.
  if (refusal === 'cursor' && parts.length > 1 && generation === 0) {
    setRange({ start: 0, end: 0 })
    restart(generation + 1)
  }
  function retry() {
    setRange({ start: 0, end: 0 })
    restart(generation + 1)
  }
  function report(start: number, end: number) {
    setRange((previous) =>
      previous.start === start && previous.end === end
        ? previous
        : { start, end },
    )
  }
  return {
    result: {
      ...result,
      key: JSON.stringify([...name, result.revision]),
      layoutRevision: nextLayout.revision,
    },
    report,
    retry,
    refusal,
    generation,
    pending: answer.state === 'loading',
    failed: answer.state === 'failed',
    more: more?.busy === true,
    retryPage:
      more?.failed === true
        ? more.onLoad
        : refill.state === 'failed'
          ? refill.onRetry
          : pages.stale
            ? retry
            : undefined,
  }
}
