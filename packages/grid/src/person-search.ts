import { useEffectEvent, useLayoutEffect, useState } from 'react'
import type { GridPerson, GridSearchSignal, GridPersonEdit } from './types'

type Results = {
  query: string
  phase: 'searching' | 'failed' | 'ready'
  people: readonly GridPerson[]
}

export function usePersonSearch<Row>(
  query: string,
  search: GridPersonEdit<Row>['search'] | undefined,
) {
  const [results, setResults] = useState<Results>({
    query,
    phase: 'searching',
    people: [],
  })
  if (results.query !== query)
    setResults({ query, phase: 'searching', people: results.people })
  const enabled = search !== undefined
  const request = useEffectEvent(
    async (text: string, signal: GridSearchSignal) => {
      if (!search) throw new Error('GRID_PICKER_SESSION')
      return search(text, signal)
    },
  )
  useLayoutEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    const signal: GridSearchSignal = controller.signal
    void request(query, signal).then(
      (matches) => {
        if (signal.aborted) return
        const unique = new Map<string, GridPerson>()
        for (const person of matches)
          if (!unique.has(person.memberId)) unique.set(person.memberId, person)
        setResults({
          query,
          phase: 'ready',
          people: Array.from(unique.values()),
        })
      },
      () => {
        if (!signal.aborted) setResults({ query, phase: 'failed', people: [] })
      },
    )
    return () => {
      controller.abort()
    }
  }, [query, enabled])
  return results
}
