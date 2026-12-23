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

type Search<Item> = (
  query: string,
  signal: SearchSignal,
) => Promise<readonly Item[]>

type Results<Item, Result> = {
  query: string
  search: Search<Item> | undefined
  phase: 'searching' | 'failed' | 'ready'
  items: readonly Result[]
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
  search: Search<Item> | undefined,
  project: (matches: readonly Item[]) => readonly Result[],
) {
  const [results, setResults] = useState<Results<Item, Result>>({
    query,
    search,
    phase: search ? 'searching' : 'ready',
    items: [],
  })
  const shown = useEffectEvent(project)
  // Without a search the last answer stays, for a popup that is closing.
  if (results.query !== query || results.search !== search)
    setResults({
      query,
      search,
      phase: search ? 'searching' : results.phase,
      items: !search || results.search === search ? results.items : [],
    })
  useLayoutEffect(() => {
    if (!search) return
    const { signal, abort } = createSearch()
    async function request(source: Search<Item>) {
      let matches: readonly Item[]
      try {
        matches = await source(query, signal)
      } catch {
        if (!signal.aborted)
          setResults({ query, search, phase: 'failed', items: [] })
        return
      }
      if (!signal.aborted)
        setResults({ query, search, phase: 'ready', items: shown(matches) })
    }
    void request(search)
    return abort
  }, [query, search])
  return { query, phase: results.phase, items: results.items }
}
