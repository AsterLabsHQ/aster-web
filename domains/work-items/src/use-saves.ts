import type { GridCellStatus } from '@aster/grid'
import { useMessages } from '@aster/i18n/work-items'
import { useToast } from '@aster/ui'
import { useState } from 'react'
import type { WorkItemChange, WorkItemsSource } from './types'

function keyOf(id: string, field: string) {
  return JSON.stringify([id, field])
}

export type SavedField = { readonly id: string; readonly field: string }

function touches({ patch }: WorkItemChange, field: string) {
  const { title, status, values, files } = patch
  if (field === 'title') return title !== undefined
  if (field === 'status') return status !== undefined
  return values?.has(field) === true || files?.field === field
}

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
  // Resolves to the fields that the server did not take, and to its reason.
  async function run(
    fields: readonly SavedField[],
    wanted: readonly WorkItemChange[],
    ask: (request: Promise<string | undefined>) => Promise<string | undefined>,
    // Without it only the caller shows the reason of a refusal.
    remember: boolean,
  ) {
    const pending: Saved = { status: 'pending' }
    setStates((current) => {
      const next = new Map(current)
      for (const { id, field } of fields) next.set(keyOf(id, field), pending)
      return next
    })
    const saved: WorkItemChange[] = []
    async function send() {
      const refusal = await onChange(wanted)
      if (typeof refusal !== 'object') return refusal
      saved.push(...refusal.saved)
      return refusal.reason
    }
    const error = await ask(send())
    const refused =
      error === undefined
        ? []
        : fields.filter(
            ({ id, field }) =>
              !saved.some((one) => one.id === id && touches(one, field)),
          )
    setStates((current) => {
      const next = new Map(current)
      for (const one of fields) {
        const key = keyOf(one.id, one.field)
        // A later save of the same field has its own answer.
        if (next.get(key) !== pending) continue
        if (error !== undefined && remember && refused.includes(one))
          next.set(key, { status: { error } })
        else next.delete(key)
      }
      return next
    })
    return { error, refused }
  }
  function state(id: string, field: string) {
    return states.get(keyOf(id, field))?.status
  }
  return {
    // Resolves to the fields that the server did not take.
    save: async (
      fields: readonly SavedField[],
      wanted: readonly WorkItemChange[],
    ) => (await run(fields, wanted, answer, true)).refused,
    // Resolves to the reason of a refusal, for a form that shows it itself.
    ask: async (
      fields: readonly SavedField[],
      wanted: readonly WorkItemChange[],
    ) => {
      const request = (one: Promise<string | undefined>) =>
        one.catch(() => title)
      return (await run(fields, wanted, request, false)).error
    },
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
