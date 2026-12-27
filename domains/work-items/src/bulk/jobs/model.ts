import type { Message } from '@aster/i18n/bulk'
import type { CancellationSignal, Next } from '@aster/platform'
import type { BatchJob, BatchRejection } from '../api'

function messages<Key extends string>(texts: Record<Key, Message>) {
  const lookup = new Map<string, Message>(Object.entries<Message>(texts))
  return (key: Key) => {
    const message = lookup.get(key)
    if (!message) throw Error('BATCH_MESSAGE')
    return message
  }
}
export const jobName = messages<BatchJob['action']>({
  update: 'jobUpdate',
  transition: 'jobTransition',
  archive: 'jobArchive',
  delete: 'jobDelete',
})

export const jobState = messages<BatchJob['status']>({
  queued: 'jobQueued',
  running: 'jobRunning',
  completed: 'jobComplete',
  failed: 'jobFailed',
  canceled: 'jobCanceled',
})

export function running(job: BatchJob) {
  return job.status === 'queued' || job.status === 'running'
}

export function outcome({ totalItems, changedItems, rejectedItems }: BatchJob) {
  const done = changedItems + rejectedItems
  return { done, untried: totalItems - done }
}

export function refusedIds(job: BatchJob, items: readonly BatchRejection[]) {
  if (running(job) || !items.length || job.rejectedItems !== items.length)
    return
  const ids = items.map(({ id }) => id)
  if (new Set(ids).size === ids.length) return ids
  return
}

type Observation = {
  readonly read: () => Promise<BatchJob | string | undefined>
  readonly report: (value: BatchJob | string) => void
  readonly finish: () => void
}

// Revisiting a project can find the same job a second time. The newest observer
// can offer selection on the current page. Share the read and release older ones.
export function followBatch() {
  let previous: string | undefined
  return async (
    observers: ReadonlySet<Observation>,
    signal: CancellationSignal,
  ): Promise<Next> => {
    const first = [...observers].at(0)
    if (!first) return 'stop'
    const value = (await first.read()) ?? 'failed'
    if (signal.aborted) return 'stop'
    const [current, ...earlier] = [...observers].reverse()
    if (!current) return 'stop'
    for (const one of earlier) one.finish()
    const key =
      typeof value === 'string'
        ? value
        : JSON.stringify([
            value.status,
            value.changedItems,
            value.rejectedItems,
          ])
    if (previous !== key || earlier.length > 0) current.report(value)
    previous = key
    if (value === 'failed') return 'failed'
    if (typeof value !== 'string' && running(value)) return 'later'
    current.finish()
    return 'stop'
  }
}
