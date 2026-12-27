import { useQueries } from '@tanstack/react-query'
import { useScope, type Reading } from './query-scope'
import type { CancellationSignal } from './resource-owner'

type Scope = ReturnType<typeof useScope>
type Group = { readonly concurrency: number }

function queue({ concurrency }: Group) {
  if (!Number.isInteger(concurrency) || concurrency < 1)
    throw new RangeError('READ_CONCURRENCY')
  let active = 0
  const waiting = new Set<() => void>()
  function wait(signal: CancellationSignal) {
    return new Promise<void>((resolve, reject) => {
      function start() {
        waiting.delete(start)
        signal.removeEventListener('abort', cancel)
        resolve()
      }
      function cancel() {
        waiting.delete(start)
        reject(new Error('READ_CANCELLED'))
      }
      if (signal.aborted) {
        cancel()
        return
      }
      waiting.add(start)
      signal.addEventListener('abort', cancel, { once: true })
    })
  }
  return async <Value>(
    read: Reading<Value>['read'],
    signal: CancellationSignal,
  ) => {
    if (active < concurrency) active++
    else await wait(signal)
    try {
      if (signal.aborted) throw new Error('READ_CANCELLED')
      return await read(signal)
    } finally {
      // Pass this slot directly to the next reading, even after a failure.
      const [next] = waiting
      if (next) next()
      else active--
    }
  }
}

type Run = ReturnType<typeof queue>
const sessions = new WeakMap<Scope, WeakMap<Group, Run>>()

function queueFor(scope: Scope, group: Group) {
  const queues = sessions.get(scope) ?? new WeakMap<Group, Run>()
  sessions.set(scope, queues)
  const run = queues.get(group) ?? queue(group)
  queues.set(group, run)
  return run
}

export function answerQueries<Value, Shown>(
  scope: Scope,
  group: Group,
  readings: Iterable<Reading<Value>>,
  select: (value: Value) => Shown,
) {
  return Array.from(readings, ({ kind, name, read, staleTime, every = 0 }) => ({
    queryKey: scope.key(kind, ...name),
    queryFn: ({ signal }: { signal: CancellationSignal }) =>
      queueFor(scope, group)(read, signal),
    select,
    staleTime,
    refetchInterval: every > 0 && every,
  }))
}

type Result<Shown> = {
  readonly data: Shown | undefined
  readonly isFetching: boolean
  readonly isError: boolean
  readonly refetch: () => Promise<unknown>
}

export function collectAnswers<Key, Shown>(
  keys: readonly Key[],
  results: readonly Result<Shown>[],
) {
  const values = new Map<Key, Shown>()
  const loading = new Set<Key>()
  const failed: Result<Shown>[] = []
  keys.forEach((key, index) => {
    const result = results.at(index)
    if (!result) return
    if (result.data !== undefined) values.set(key, result.data)
    else if (result.isFetching) loading.add(key)
    // A failed refresh keeps the previous answer and can still be retried.
    if (result.isError && !result.isFetching) failed.push(result)
  })
  function retry() {
    for (const result of failed) void result.refetch()
  }
  return { values, loading, retry: failed.length ? retry : undefined }
}

// Give each key a distinct reading. Readers that pass the same group object
// share a limit within this session, including on retry.
export function useAnswers<Key, Value, Shown>(
  group: Group,
  readings: ReadonlyMap<Key, Reading<Value>>,
  select: (value: Value) => Shown,
) {
  const scope = useScope()
  const queries = answerQueries(scope, group, readings.values(), select)
  type Selected = { queryFnData: Value; data: Shown }
  const results = useQueries<Selected[]>({ queries })
  return collectAnswers([...readings.keys()], results)
}
