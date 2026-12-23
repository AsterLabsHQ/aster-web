import type { ComposerMessage } from '@aster/editor'
import { useMessages } from '@aster/i18n'
import { useKept, usePages, type Reading } from '@aster/platform'
import { useState } from 'react'
import type { WorkItemChange } from '../types'
import { useRefusalToast } from '../use-saves'
import type {
  RecordComment,
  RecordDetail,
  RecordPlace,
  RecordRefusal,
  RecordsApi,
  RecordType,
} from './api'
import { toRecordChange } from './definition'
import { createQueue } from './queue'

export function recordReading(
  api: RecordsApi,
  place: RecordPlace,
): Reading<RecordDetail | null> {
  return {
    kind: 'detail',
    name: ['record', place.projectId, place.recordId],
    staleTime: 0,
    read: (signal) => api.read(place, signal),
  }
}

function useRefusals() {
  const t = useMessages()
  return (refusal: RecordRefusal) => {
    switch (refusal) {
      case 'stale':
        return t('recordStale')
      case 'forbidden':
        return t('recordForbidden')
      case 'incomplete':
        return t('recordIncomplete')
      case 'invalid':
        return t('recordInvalid')
      case 'gone':
        return t('placeGone')
      case 'failed':
        return t('recordFailed')
    }
  }
}

type Patch = WorkItemChange['patch']

// Saves one change after the other, because each needs the revision of the one before.
export function useRecordChanges(
  api: RecordsApi,
  place: RecordPlace,
  type: RecordType,
  onSaved: () => void,
) {
  const t = useMessages()
  const refusalText = useRefusals()
  const kept = useKept(recordReading(api, place))
  const [enqueue] = useState(createQueue)
  const [waiting, setWaiting] = useState<readonly { patch: Patch }[]>([])
  async function send(patch: Patch) {
    const detail = kept.get()
    if (!detail) return t('placeGone')
    const change = toRecordChange(detail, type, patch)
    if (!change) return t('itemsBothDates')
    const result = await api.change(place, detail.record.revision, change)
    if (typeof result === 'string') {
      // The next change starts from what is there now.
      if (result === 'stale' || result === 'gone') await kept.refresh()
      return refusalText(result)
    }
    kept.set({ ...detail, record: result })
    // The rights and the computed fields can depend on the new value.
    void kept.refresh()
    onSaved()
    return
  }
  function onChange(patch: Patch) {
    const step = { patch }
    setWaiting((current) => [...current, step])
    return enqueue(() => send(patch)).finally(() => {
      setWaiting((current) => current.filter((one) => one !== step))
    })
  }
  // The changes of one save, up to the first refusal.
  async function save(changes: readonly WorkItemChange[]) {
    for (const { patch } of changes) {
      const refusal = await onChange(patch)
      if (refusal !== undefined) return refusal
    }
    return
  }
  return { waiting, save }
}

export function useRecordHistory(api: RecordsApi, place: RecordPlace) {
  return usePages({
    kind: 'detail',
    name: ['history', place.projectId, place.recordId],
    staleTime: 0,
    read: (cursor, signal) => api.listHistory(place, cursor, signal),
  })
}

export type UnsentComment = {
  readonly key: string
  readonly message: ComposerMessage
  // Why the server does not have it. Without a reason it is on its way.
  readonly reason?: string | undefined
  // The comment that it became. It stands here until the list has it.
  readonly sent?: RecordComment
}

export function useRecordComments(api: RecordsApi, place: RecordPlace) {
  const t = useMessages()
  const refusalText = useRefusals()
  const answer = useRefusalToast(t('recordCommentNotSent'))
  const [draft, setDraft] = useState('')
  const [unsent, setUnsent] = useState<readonly UnsentComment[]>([])
  const [enqueue] = useState(createQueue)
  const pages = usePages({
    kind: 'detail',
    name: ['comments', place.projectId, place.recordId],
    staleTime: 0,
    read: (cursor, signal) => api.listComments(place, cursor, signal),
  })
  function mark(key: string, change: Partial<UnsentComment>) {
    setUnsent((current) =>
      current.map((one) => (one.key === key ? { ...one, ...change } : one)),
    )
  }
  function discard(key: string) {
    setUnsent((current) => current.filter((one) => one.key !== key))
  }
  async function post(key: string, message: ComposerMessage) {
    const result = await api.addComment(place, key, message)
    if (typeof result === 'string') return refusalText(result)
    mark(key, { sent: result })
    await pages.refresh()
    return
  }
  // In the order of writing. The same key never adds a second comment.
  function send(key: string, message: ComposerMessage) {
    void enqueue(async () => {
      const reason = await answer(post(key, message))
      if (reason !== undefined) mark(key, { reason })
    })
  }
  return {
    pages,
    draft,
    setDraft,
    unsent,
    discard,
    add: (message: ComposerMessage) => {
      const key = api.newKey()
      setUnsent((current) => [...current, { key, message }])
      send(key, message)
    },
    retry: ({ key, message }: UnsentComment) => {
      mark(key, { reason: undefined })
      send(key, message)
    },
    correct: (comment: RecordComment, message: ComposerMessage) => {
      async function settle() {
        const result = await api.correctComment(place, comment, message)
        const refusal = typeof result === 'string' ? result : undefined
        if (refusal === undefined || refusal === 'stale') await pages.refresh()
        return refusal && refusalText(refusal)
      }
      return answer(settle())
    },
  }
}
