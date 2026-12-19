import { useEffectEvent, useLayoutEffect, useState } from 'react'
import type { GridSearchSignal } from './types'

type Results<Item> = {
  query: string
  phase: 'searching' | 'failed' | 'ready'
  items: readonly Item[]
}

export function createSearch() {
  const controller = new AbortController()
  const signal: GridSearchSignal = controller.signal
  return {
    signal,
    abort: () => {
      controller.abort()
    },
  }
}

export function useGridSearch<Item>(
  query: string,
  search:
    | ((query: string, signal: GridSearchSignal) => Promise<readonly Item[]>)
    | undefined,
  identity: (item: Item) => string,
) {
  const [results, setResults] = useState<Results<Item>>({
    query,
    phase: 'searching',
    items: [],
  })
  if (results.query !== query)
    setResults({ query, phase: 'searching', items: results.items })
  const enabled = search !== undefined
  const request = useEffectEvent(
    async (text: string, signal: GridSearchSignal) => {
      if (!search) throw new Error('GRID_PICKER_SESSION')
      return search(text, signal)
    },
  )
  useLayoutEffect(() => {
    if (!enabled) return
    const { signal, abort } = createSearch()
    void request(query, signal).then(
      (matches) => {
        if (signal.aborted) return
        const unique = new Map<string, Item>()
        for (const item of matches) {
          const id = identity(item)
          if (!unique.has(id)) unique.set(id, item)
        }
        setResults({
          query,
          phase: 'ready',
          items: Array.from(unique.values()),
        })
      },
      () => {
        if (!signal.aborted) setResults({ query, phase: 'failed', items: [] })
      },
    )
    return abort
  }, [query, enabled, identity])
  return results
}
