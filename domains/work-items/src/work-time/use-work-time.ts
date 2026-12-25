import { useMessages } from '@aster/i18n/work-items'
import {
  useAnswer,
  useKept,
  useOnScreen,
  usePages,
  useQueue,
  useRefresh,
} from '@aster/platform'
import { useToast } from '@aster/ui'
import { useState } from 'react'
import type { RecordPlace } from '../record/api'
import {
  workTimeSummaryReading,
  type NewWorkTimeEntry,
  type UpdatedWorkTimeEntry,
  type WorkTimeApi,
  type WorkTimeEntry,
  type WorkTimeRefusal,
} from './api'
import { addMinutes, entriesOf, minutesOf } from './duration'
import { refusalText } from './texts'

export type EntryNote = {
  readonly pending?: string
  readonly error?: string
}

export type UpdateOutcome =
  | { readonly entry: WorkTimeEntry }
  // `latest`: the entry as it is now, where the list shows it.
  | { readonly refusal: WorkTimeRefusal; readonly latest?: WorkTimeEntry }

// Whether the page shows something that is not so any more, such as the right to log.
export function isOutdated(refusal: WorkTimeRefusal) {
  return refusal === 'disabled' || refusal === 'forbidden' || refusal === 'gone'
}

export function useWorkTime(
  api: WorkTimeApi,
  place: RecordPlace,
  me: string,
  teamSummary: boolean,
) {
  const t = useMessages()
  const isOnScreen = useOnScreen()
  const enqueue = useQueue()
  const refreshAll = useRefresh()
  const { show } = useToast()
  const summaryReading = workTimeSummaryReading(api, place, teamSummary)
  const summaryKept = useKept(summaryReading)
  const summary = useAnswer({
    ...summaryReading,
    select: (value) => value,
  })
  const pages = usePages({
    kind: 'detail',
    name: ['work-time', place.projectId, place.recordId],
    staleTime: 0,
    read: (cursor, signal) => api.list(place, cursor, signal),
  })
  const [notes, setNotes] = useState<ReadonlyMap<string, EntryNote>>(new Map())

  function setNote(id: string, next: EntryNote | undefined) {
    setNotes((all) => {
      const updated = new Map(all)
      if (next === undefined) updated.delete(id)
      else updated.set(id, next)
      return updated
    })
  }

  function findEntry(id: string): WorkTimeEntry | undefined {
    return entriesOf(pages.get()).find((one) => one.id === id)
  }

  // The totals follow at once, and the server has the last word.
  function count(minutes: number) {
    if (minutes !== 0)
      summaryKept.change((value) => addMinutes(value, me, minutes))
    void summaryKept.refresh()
    void pages.refresh()
  }

  function create(
    key: string,
    input: NewWorkTimeEntry,
  ): Promise<WorkTimeEntry | WorkTimeRefusal> {
    return enqueue(async () => {
      const result = await api.create(place, key, input)
      if (typeof result === 'string') {
        if (!isOnScreen())
          show({
            tone: 'destructive',
            title: t('workTimeNotSaved'),
            detail: refusalText(t, result),
          })
        return result
      }
      pages.change((page, index) =>
        index === 0 ? { ...page, items: [...page.items, result] } : page,
      )
      count(minutesOf(result))
      return result
    })
  }

  function update(
    entryId: string,
    input: UpdatedWorkTimeEntry,
  ): Promise<UpdateOutcome> {
    return enqueue(async () => {
      const result = await api.update(place, entryId, input)
      if (typeof result === 'string') {
        if (result === 'stale' || result === 'voided') {
          await pages.refresh()
          void summaryKept.refresh()
        }
        if (!isOnScreen())
          show({
            tone: 'destructive',
            title: t('workTimeNotSaved'),
            detail: refusalText(t, result),
          })
        const latest = findEntry(entryId)
        return latest === undefined || latest.revision === input.revision
          ? { refusal: result }
          : { refusal: result, latest }
      }
      const before = minutesOf(findEntry(entryId))
      setNote(entryId, undefined)
      pages.change((page) => ({
        ...page,
        items: page.items.map((one) => (one.id === entryId ? result : one)),
      }))
      count(minutesOf(result) - before)
      return { entry: result }
    })
  }

  function voidEntry(entry: WorkTimeEntry) {
    setNote(entry.id, { pending: t('workTimeVoiding') })
    void enqueue(async () => {
      const result = await api.voidEntry(place, entry.id, entry.revision)
      if (typeof result === 'string') {
        const reason = refusalText(t, result)
        setNote(entry.id, { error: reason })
        if (!isOnScreen())
          show({
            tone: 'destructive',
            title: t('workTimeNotVoided'),
            detail: reason,
          })
        if (isOutdated(result)) void refreshAll()
        else if (result !== 'failed') count(0)
        return
      }
      pages.change((page) => ({
        ...page,
        items: page.items.filter((one) => one.id !== entry.id),
      }))
      setNote(entry.id, undefined)
      count(-minutesOf(entry))
    })
  }

  return {
    pages,
    summary,
    noteOf: (id: string) => notes.get(id) ?? {},
    create,
    update,
    voidEntry,
    refreshAll,
    refreshSummary: summaryKept.refresh,
  }
}
