import { useMessages } from '@aster/i18n/work-items'
import { useKept, usePages, useQueue, type Reading } from '@aster/platform'
import { useState } from 'react'
import type { WorkItemChange } from '../types'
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
      case 'closed':
        return t('recordClosed')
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
