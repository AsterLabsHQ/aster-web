import type { GridCellStatus } from '@aster/grid'
import { useMessages } from '@aster/i18n/work-items'
import { useToast } from '@aster/ui'
import { useState } from 'react'
import type { WorkItemChange, WorkItemsSource } from './types'

function keyOf(id: string, field: string) {
  return JSON.stringify([id, field])
}

export type SavedField = { readonly id: string; readonly field: string }

type Saved = { readonly status: NonNullable<GridCellStatus> }

// Waits for the answer and tells the person about a refusal. A request that fails without
// an answer counts as refused.
export function useRefusalToast(title: string) {
  const { show } = useToast()
  return async (request: Promise<string | undefined>) => {
    try {
      const detail = await request
      if (detail !== undefined) show({ tone: 'destructive', title, detail })
      return detail
    } catch {
      show({ tone: 'destructive', title })
      return title
    }
  }
}

// Remembers which fields wait for the server and which ones it refused. The views and the drawer
// share it, so a refusal is still there after the person went to another one.
export function useSaves(onChange: WorkItemsSource['onChange']) {
  const t = useMessages()
  const title = t('itemsNotChanged')
  const answer = useRefusalToast(title)
  const [states, setStates] = useState<ReadonlyMap<string, Saved>>(new Map())
  async function run(
    fields: readonly SavedField[],
    request: () => Promise<string | undefined>,
    // Without it only the caller shows the reason of a refusal.
    remember: boolean,
  ) {
    const pending: Saved = { status: 'pending' }
    const keys = fields.map(({ id, field }) => keyOf(id, field))
    setStates((current) => {
      const next = new Map(current)
      for (const key of keys) next.set(key, pending)
      return next
    })
    const error = await request()
    setStates((current) => {
      const next = new Map(current)
      for (const key of keys) {
        // A later save of the same field has its own answer.
        if (next.get(key) !== pending) continue
        if (error === undefined || !remember) next.delete(key)
        else next.set(key, { status: { error } })
      }
      return next
    })
    return error
  }
  function state(id: string, field: string) {
    return states.get(keyOf(id, field))?.status
  }
  return {
    save: async (
      fields: readonly SavedField[],
      changes: readonly WorkItemChange[],
    ) => {
      const error = await run(fields, () => answer(onChange(changes)), true)
      return error === undefined
    },
    // Resolves to the reason of a refusal, for a form that shows it itself.
    ask: (fields: readonly SavedField[], changes: readonly WorkItemChange[]) =>
      run(fields, () => onChange(changes).catch(() => title), false),
    state,
    refusal: (id: string, field: string) => {
      const status = state(id, field)
      return status === undefined || status === 'pending'
        ? undefined
        : status.error
    },
  }
}

export type Saves = ReturnType<typeof useSaves>
