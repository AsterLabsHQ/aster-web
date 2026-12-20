import { useChoiceSearch } from '@aster/ui'
import { useCallback } from 'react'
import type { GridSearchSignal } from './types'

export function useGridSearch<Item>(
  query: string,
  search:
    | ((query: string, signal: GridSearchSignal) => Promise<readonly Item[]>)
    | undefined,
  identity: (item: Item) => string,
) {
  const distinct = useCallback(
    (matches: readonly Item[]) => {
      const unique = new Map<string, Item>()
      for (const item of matches) {
        const id = identity(item)
        if (!unique.has(id)) unique.set(id, item)
      }
      return Array.from(unique.values())
    },
    [identity],
  )
  return useChoiceSearch(query, search, distinct)
}
