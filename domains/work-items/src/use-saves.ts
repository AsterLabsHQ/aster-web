import type { GridCellStatus } from '@aster/grid'
import { useState } from 'react'
import type { WorkItemChange, WorkItemsSource } from './types'

function keyOf(id: string, field: string) {
  return JSON.stringify([id, field])
}

export type SavedField = { readonly id: string; readonly field: string }

type Saved = { readonly status: NonNullable<GridCellStatus> }

// Remembers which fields wait for the server and which ones it refused.
export function useSaves(onChange: WorkItemsSource['onChange']) {
  const [states, setStates] = useState<ReadonlyMap<string, Saved>>(new Map())
  async function save(
    fields: readonly SavedField[],
    changes: readonly WorkItemChange[],
  ) {
    const pending: Saved = { status: 'pending' }
    const keys = fields.map(({ id, field }) => keyOf(id, field))
    setStates((current) => {
      const next = new Map(current)
      for (const key of keys) next.set(key, pending)
      return next
    })
    const error = await onChange(changes)
    setStates((current) => {
      const next = new Map(current)
      for (const key of keys) {
        // A later save of the same field has its own answer.
        if (next.get(key) !== pending) continue
        if (error === undefined) next.delete(key)
        else next.set(key, { status: { error } })
      }
      return next
    })
    return error === undefined
  }
  return {
    save,
    state: (id: string, field: string) => states.get(keyOf(id, field))?.status,
  }
}
