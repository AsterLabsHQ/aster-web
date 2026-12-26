import type { ComposerMessage } from '@aster/editor'
import { useMessages } from '@aster/i18n/work-items'
import { useKept, usePages, useQueue, type Reading } from '@aster/platform'
import { useState } from 'react'
import type { WorkItemChange } from '../types'
import { useRefusalToast } from '../use-saves'
import type {
  RecordDetail,
  RecordPlace,
  RecordRead,
  RecordRefusal,
  RecordsApi,
  RecordType,
} from './api'
import { toRecordChange } from './definition'
import { itemAccess } from './lifecycle'
import { createRow } from './row'

export function recordKey(place: RecordPlace) {
  return {
    kind: 'detail',
    name: ['record', place.projectId, place.recordId],
  } as const
}

export function recordReading(
  api: RecordsApi,
  place: RecordPlace,
): Reading<RecordRead> {
  return {
    ...recordKey(place),
    staleTime: 0,
    read: (signal) => api.read(place, signal),
  }
}

export function useRefusals() {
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

export type RecordQueue = ReturnType<typeof useRecordQueue>

// The header and the body share the same sequence, even in the drawer,
// whose frame stays mounted while the person opens another item.
export function useRecordQueue(api: RecordsApi, place: RecordPlace) {
  const kept = useKept(recordReading(api, place))
  const enqueue = useQueue()
  const { projectId, recordId } = place
  const [current, setCurrent] = useState(() => ({
    projectId,
    recordId,
    row: createRow(),
  }))
  if (current.projectId !== projectId || current.recordId !== recordId)
    setCurrent({ projectId, recordId, row: createRow() })
  const { row } = current
  function submit<Value>(send: (detail: RecordDetail) => Promise<Value>) {
    const seen = kept.get()
    row.join(seen && 'record' in seen ? seen.record.revision : undefined)
    return enqueue<Value | 'gone' | 'stale'>(async () => {
      const detail = kept.get()
      if (!detail) return 'gone'
      if ('archived' in detail || row.read() !== detail.record.revision)
        return 'stale'
      return send(detail)
    }).finally(() => {
      row.leave()
    })
  }
  function update(change: (detail: RecordDetail) => RecordDetail) {
    kept.change((current) =>
      current && 'record' in current ? change(current) : current,
    )
  }
  return { kept, update, row, submit, enqueue }
}

// Saves one change after the other, because each needs the revision of the one before.
export function useRecordChanges(
  api: RecordsApi,
  place: RecordPlace,
  type: RecordType,
  { kept, update, row, submit }: RecordQueue,
  // The history has something new.
  onHistory: () => void,
  onArchive: (revision: string) => void,
) {
  const t = useMessages()
  const refusalText = useRefusals()
  const [waiting, setWaiting] = useState<readonly { patch: Patch }[]>([])
  async function send(detail: RecordDetail, patch: Patch) {
    if (!itemAccess(detail.record, false).edit) return t('recordStale')
    const change = toRecordChange(detail, type, patch)
    if (change === 'moved') return t('stepMoved')
    if (!change) return t('itemsBothDates')
    const { revision } = detail.record
    const result = await api.change(place, revision, change)
    if (typeof result === 'string') {
      if (result === 'stale' || result === 'gone') {
        row.move(undefined)
        onHistory()
        await kept.refresh()
      }
      return refusalText(result)
    }
    if (result.archivedAt !== undefined) {
      onArchive(result.revision)
      return
    }
    row.move(result.revision)
    update((current) => ({ ...current, record: result }))
    // The rights and the computed fields can depend on the new value.
    void kept.refresh()
    onHistory()
    return
  }
  function onChange(patch: Patch) {
    const step = { patch }
    setWaiting((current) => [...current, step])
    return submit(async (detail) => ({ refusal: await send(detail, patch) }))
      .then((result) =>
        typeof result === 'string' ? refusalText(result) : result.refusal,
      )
      .finally(() => {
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

export function historyName({ projectId, recordId }: RecordPlace) {
  return ['history', projectId, recordId]
}

export function useRecordHistory(api: RecordsApi, place: RecordPlace) {
  return usePages({
    kind: 'detail',
    name: historyName(place),
    staleTime: 0,
    read: (cursor, signal) => api.listHistory(place, cursor, signal),
  })
}

export type UnsentComment = {
  readonly key: string
  readonly message: ComposerMessage
  // Why the server does not have it. Without a reason it is on its way.
  readonly reason?: string | undefined
}

export function useRecordComments(
  api: RecordsApi,
  place: RecordPlace,
  me: string,
) {
  const t = useMessages()
  const refusalText = useRefusals()
  const answer = useRefusalToast(t('recordCommentNotSent'))
  const [draft, setDraft] = useState('')
  const [unsent, setUnsent] = useState<readonly UnsentComment[]>([])
  const enqueue = useQueue()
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
  // The server refuses a mention of the author.
  function others({ text, mentions }: ComposerMessage) {
    return { text, mentions: mentions.filter((id) => id !== me) }
  }
  async function post(key: string, message: ComposerMessage) {
    const result = await api.addComment(place, key, others(message))
    if (typeof result === 'string') return refusalText(result)
    pages.change((page, index) =>
      index === 0
        ? {
            ...page,
            items: [result, ...page.items.filter(({ id }) => id !== result.id)],
          }
        : page,
    )
    discard(key)
    void pages.refresh()
    return
  }
  async function replace(id: string, message: ComposerMessage) {
    const comment = pages
      .get()
      .flatMap(({ items }) => items)
      .find((one) => one.id === id)
    if (!comment) return t('placeGone')
    // The same text again, such as a second press.
    if (comment.body === message.text) return
    const result = await api.correctComment(place, comment, others(message))
    if (typeof result === 'string') {
      if (result !== 'stale') return refusalText(result)
      await pages.refresh()
      return t('recordCommentStale')
    }
    pages.change((page) => ({
      ...page,
      items: page.items.map((one) => (one.id === id ? result : one)),
    }))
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
    correct: (id: string, message: ComposerMessage) =>
      enqueue(() => answer(replace(id, message))),
  }
}
