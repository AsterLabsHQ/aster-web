import {
  useKept,
  useOnScreen,
  usePages,
  useQueue,
  useRefreshOf,
} from '@aster/platform'
import { useState } from 'react'
import { afterDetail } from './model'
import {
  reviewReading,
  type Access,
  type AccessRequest,
  type AccessRefusal,
  type Decision,
} from '../data/access'

export function useReview(access: Access) {
  const pages = usePages(reviewReading(access))
  const refresh = useRefreshOf()
  const onScreen = useOnScreen()
  const [notice, setNotice] = useState<'taken' | 'changed'>()
  const [focus, setFocus] = useState<object>()
  const { kind, id } = access
  const loaded = pages.answer.state === 'ready' ? pages.answer.value : []
  const refusal = loaded.find((page) => page.refusal)?.refusal
  const hidden = refusal === 'hidden'
  const failed =
    pages.answer.state === 'failed' ||
    pages.stale ||
    (refusal !== undefined && !hidden)
  return {
    loading: pages.answer.state === 'loading',
    hidden,
    failed,
    rows: loaded.flatMap((page) => page.items),
    more: pages.more,
    refresh: () => {
      setNotice(undefined)
      void pages.refresh()
    },
    notice,
    focus,
    review: {
      onScreen,
      settled: (result: AccessRequest | AccessRefusal, conflict: boolean) => {
        if (result === 'hidden') {
          pages.change(() => ({ items: [], refusal: 'hidden' }))
        } else if (typeof result !== 'string') {
          pages.change((page) => ({
            ...page,
            items: afterDetail(page.items, result),
          }))
        }
        if (conflict)
          setNotice(
            typeof result !== 'string' &&
              (result.status === 'approved' || result.status === 'rejected')
              ? 'taken'
              : 'changed',
          )
        if (typeof result === 'string' || result.status !== 'pending')
          setFocus({})
        void pages.refresh()
        void refresh({ kind: 'metadata', name: ['members', kind, id] })
        void refresh({ kind: 'metadata', name: ['candidates', kind, id] })
      },
    },
  }
}

export function useDecision(
  { kind, id, api }: Access,
  requestId: string,
  { onScreen, settled }: ReturnType<typeof useReview>['review'],
) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<AccessRefusal>()
  const enqueue = useQueue()
  const detail = useKept({
    name: ['request', kind, id, requestId],
    kind: 'preview',
    read: (signal) => api.detail(requestId, signal),
  })
  function decide(row: AccessRequest, choice: Decision) {
    setBusy(true)
    setError(undefined)
    void enqueue(async () => {
      const result = await api.decide(row, choice)
      if (!onScreen()) return
      if (result === 'taken') {
        // Read this exact request, even if it is no longer in the pending queue.
        const current = await detail.read()
        if (onScreen()) settled(current ?? 'failed', true)
      } else if (typeof result === 'string' && result !== 'hidden') {
        setError(result)
      } else settled(result, false)
      setBusy(false)
    })
  }
  return { decide, busy, error }
}
