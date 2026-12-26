import { currentDay } from '@aster/i18n'
import { usePages } from '@aster/platform'
import { useId } from 'react'
import type { MyWorkApi, WorkOrder } from './api'

export function useMyWork(
  api: MyWorkApi,
  sort: WorkOrder,
  includeCompleted: boolean,
  revision: number,
) {
  const view = useId()
  const { answer, more, refresh, refreshing, stale } = usePages({
    kind: 'window',
    // Reopening the page or returning to an earlier sort starts a new cursor chain.
    name: ['my-work', sort, includeCompleted, view, revision],
    staleTime: 0,
    read: async (cursor, signal) => ({
      ...(await api.list(
        { sort, includeCompleted, ...(cursor !== undefined && { cursor }) },
        signal,
      )),
      today: currentDay(),
    }),
  })
  function readAgain() {
    void refresh()
  }
  return {
    answer,
    readAgain,
    // A failed refresh needs another reading from the start, not the next cursor.
    more: stale ? { busy: refreshing, failed: true, onLoad: readAgain } : more,
    stale,
  }
}
