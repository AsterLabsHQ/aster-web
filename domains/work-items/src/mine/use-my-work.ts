import { currentDay } from '@aster/i18n'
import { usePages } from '@aster/platform'
import { useId, useState } from 'react'
import type { MyWorkApi, WorkQuestion } from './api'

export function useMyWork(
  api: MyWorkApi,
  question: WorkQuestion,
  revision: number,
) {
  const view = useId()
  const { answer, more, refresh, refreshing, stale } = usePages({
    kind: 'window',
    // Reopening the page or returning to an earlier sort starts a new cursor chain.
    name: ['my-work', question, view, revision],
    staleTime: 0,
    read: async (cursor, signal) => ({
      ...(await api.list(
        { ...question, ...(cursor !== undefined && { cursor }) },
        signal,
      )),
      today: currentDay(),
    }),
  })
  // The numbers stay beside their filters while another question is on its way.
  const latest = answer.state === 'ready' ? answer.value[0]?.summary : undefined
  const [counts, setCounts] = useState(latest)
  if (latest && latest !== counts) setCounts(latest)
  function readAgain() {
    void refresh()
  }
  return {
    answer,
    counts: latest ?? counts,
    readAgain,
    // A failed refresh needs another reading from the start, not the next cursor.
    more: stale ? { busy: refreshing, failed: true, onLoad: readAgain } : more,
    stale,
  }
}
