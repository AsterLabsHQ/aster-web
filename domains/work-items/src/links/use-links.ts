import { useMessages } from '@aster/i18n/work-items'
import {
  useOnScreen,
  usePages,
  useQueue,
  useRefresh,
  useRefreshOf,
} from '@aster/platform'
import { useToast } from '@aster/ui'
import { useState } from 'react'
import type { RecordPlace } from '../record/api'
import type { Link, LinkedItem, LinkRefusal, LinksApi } from './api'
import { idOfLink } from './ends'
import { linkRefusalText } from './texts'

type Note = { readonly pending?: string; readonly error?: string }

export function useLinks(api: LinksApi, place: RecordPlace) {
  const t = useMessages()
  const { show } = useToast()
  const isOnScreen = useOnScreen()
  const enqueue = useQueue()
  const refreshAll = useRefresh()
  const refreshOf = useRefreshOf()
  const [notes, setNotes] = useState<ReadonlyMap<string, Note>>(new Map())
  const pages = usePages({
    kind: 'detail',
    name: ['links', place.projectId, place.recordId],
    staleTime: 0,
    read: (cursor, signal) => api.list(place, cursor, signal),
  })
  function note(id: string, next: Note) {
    setNotes((all) => new Map(all).set(id, next))
  }
  async function refresh() {
    // Computed fields of the item can depend on its links.
    void refreshOf({
      kind: 'detail',
      name: ['record', place.projectId, place.recordId],
    })
    await pages.refresh()
  }
  // The page showed something that is not so any more.
  function correct(refusal: LinkRefusal) {
    if (refusal !== 'failed') void refreshAll()
  }
  function undo({ relationId, sourceId, targetId, record }: LinkedItem) {
    void enqueue(async () => {
      const refusal = await api.add(place.projectId, {
        relationId,
        sourceId,
        targetId,
      })
      if (refusal !== undefined) {
        show({
          tone: 'destructive',
          title: t('linksNotAdded', { title: record.title }),
          detail: linkRefusalText(t, refusal),
        })
        correct(refusal)
      }
      await refresh()
    })
  }
  return {
    pages,
    noteOf: (item: LinkedItem) => notes.get(idOfLink(item)),
    refresh,
    // Resolves to the reason when the server refuses. The changes of one person go one
    // after the other, because one can make room for the next.
    add: (link: Link, title: string) =>
      enqueue(async () => {
        const refusal = await api.add(place.projectId, link)
        if (refusal === undefined) return undefined
        const reason = linkRefusalText(t, refusal)
        // The dialog is gone, and with it the place for the reason.
        if (!isOnScreen())
          show({
            tone: 'destructive',
            title: t('linksNotAdded', { title }),
            detail: reason,
          })
        correct(refusal)
        return reason
      }),
    remove: (item: LinkedItem) => {
      const id = idOfLink(item)
      const { relationId, sourceId, targetId, record } = item
      note(id, { pending: t('linksRemoving') })
      void enqueue(async () => {
        const refusal = await api.remove(place.projectId, {
          relationId,
          sourceId,
          targetId,
        })
        if (refusal !== undefined) {
          const reason = linkRefusalText(t, refusal)
          note(id, { error: reason })
          if (!isOnScreen())
            show({
              tone: 'destructive',
              title: t('linksNotRemoved', { title: record.title }),
              detail: reason,
            })
          correct(refusal)
          return
        }
        pages.change((page) => ({
          ...page,
          items: page.items.filter((one) => idOfLink(one) !== id),
        }))
        note(id, {})
        show({
          title: t('linksRemoved', { title: record.title }),
          action: {
            label: t('recycleUndo'),
            onSelect: () => {
              undo(item)
            },
          },
        })
        await refresh()
      })
    },
  }
}
