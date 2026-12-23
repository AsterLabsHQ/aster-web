import { usePages, type CancellationSignal } from '@aster/platform'
import { useEffect, useEffectEvent, useState } from 'react'
import type { WorkloadApi, WorkloadPage, WorkloadQuestion } from './api'

type Result = {
  readonly pages: readonly WorkloadPage[]
  readonly question: WorkloadQuestion
  readonly revision: number
}

// The answer to a question. The answer to the question before stays until it is here.
export function useWorkload(
  api: WorkloadApi,
  spaceId: string,
  question: WorkloadQuestion,
) {
  const { answer, more, refresh } = usePages<WorkloadPage>({
    kind: 'window',
    name: ['workload', spaceId, question],
    staleTime: 0,
    read: (cursor, signal: CancellationSignal) =>
      api.query(spaceId, question, cursor, signal),
  })
  const [result, setResult] = useState<Result>()
  if (answer.state === 'ready' && answer.value !== result?.pages)
    setResult({
      pages: answer.value,
      question,
      revision: (result?.revision ?? 0) + 1,
    })
  return {
    result,
    refresh,
    busy: answer.state === 'loading',
    onRetry: answer.state === 'failed' ? answer.onRetry : undefined,
    more: answer.state === 'ready' ? more : undefined,
    complete: answer.state === 'ready' && more === undefined,
  }
}

// Loads one page after the other for as long as somebody needs more of them.
export function useMore(
  more: ReturnType<typeof useWorkload>['more'],
  needed: boolean,
) {
  const next = useEffectEvent(() => {
    more?.onLoad()
  })
  const ready = needed && more !== undefined && !more.busy && !more.failed
  useEffect(() => {
    if (ready) next()
  }, [ready])
}
