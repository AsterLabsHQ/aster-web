import { useEffectEvent, useLayoutEffect, useState } from 'react'
export type SearchSignal = {
  readonly aborted: boolean
  addEventListener: (
    type: 'abort',
    listener: () => void,
    options?: { once: boolean },
  ) => void
  removeEventListener: (type: 'abort', listener: () => void) => void
}

type Results<Item> = {
  query: string
  phase: 'searching' | 'failed' | 'ready'
  items: readonly Item[]
}

export function createSearch() {
  const controller = new AbortController()
  const signal: SearchSignal = controller.signal
  return {
    signal,
    abort: () => {
      controller.abort()
    },
  }
}

export function useChoiceSearch<Item, Result>(
  query: string,
  search:
    | ((query: string, signal: SearchSignal) => Promise<readonly Item[]>)
    | undefined,
  project: (matches: readonly Item[]) => readonly Result[],
) {
  const [results, setResults] = useState<Results<Result>>({
    query,
    phase: 'searching',
    items: [],
  })
  if (results.query !== query)
    setResults({ query, phase: 'searching', items: results.items })
  const enabled = search !== undefined
  const request = useEffectEvent(async (text: string, signal: SearchSignal) => {
    if (!search) throw new Error('CHOICE_SEARCH_REQUIRED')
    return search(text, signal)
  })
  useLayoutEffect(() => {
    if (!enabled) return
    const { signal, abort } = createSearch()
    void request(query, signal).then(
      (matches) => {
        if (signal.aborted) return
        setResults({ query, phase: 'ready', items: project(matches) })
      },
      () => {
        if (!signal.aborted) setResults({ query, phase: 'failed', items: [] })
      },
    )
    return abort
  }, [query, enabled, project])
  return results
}
