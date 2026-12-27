import { useAnswer, useKept, useQueue, type Reading } from '@aster/platform'
import { useState } from 'react'
import { running } from './model'
import { detail, history, type BatchContext } from './readings'

export function useResult<Value extends object>(
  reading: Reading<Value | string>,
) {
  const answer = useAnswer({ ...reading, select: (value) => value })
  const kept = useKept(reading)
  const value = answer.state === 'ready' ? answer.value : undefined
  return {
    value: typeof value === 'string' ? undefined : value,
    error:
      typeof value === 'string'
        ? value
        : answer.state === 'failed'
          ? 'failed'
          : undefined,
    retry: () => void kept.refresh(),
  }
}

export function useJob(context: BatchContext, id: string) {
  const reading = detail(context, id)
  const answer = useResult(reading)
  const kept = useKept(reading)
  const list = useKept(history(context))
  const enqueue = useQueue()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string>()
  function stop() {
    const job = kept.get()
    if (
      pending ||
      job === undefined ||
      typeof job === 'string' ||
      !running(job)
    )
      return
    setPending(true)
    setError(undefined)
    void enqueue(async () => {
      const latest = await context.api.cancel(context.projectId, id)
      if (typeof latest === 'string') setError(latest)
      else {
        kept.change(() => latest)
        void list.refresh()
      }
      setPending(false)
    })
  }
  return { ...answer, pending, stop, refusal: error }
}
