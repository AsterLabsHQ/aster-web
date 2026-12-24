import { useMessages } from '@aster/i18n'
import { useOnScreen, usePages, useQueue, useRefresh } from '@aster/platform'
import { useToast } from '@aster/ui'
import { useState } from 'react'
import type { RecordPlace } from '../record/api'
import type { LinkedItem, LinksApi } from './api'
import { idOfLink } from './ends'
import { linkRefusalText } from './texts'

type Note = { readonly pending?: string; readonly error?: string }

export function useLinks(api: LinksApi, place: RecordPlace) {
  const t = useMessages()
  const { show } = useToast()
  const isOnScreen = useOnScreen()
  const enqueue = useQueue()
  // Computed fields of the item can depend on its links.
  const refresh = useRefresh()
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
  function undo({ relationId, sourceId, targetId, record }: LinkedItem) {
    void enqueue(async () => {
      const refusal = await api.add(place.projectId, {
        relationId,
        sourceId,
        targetId,
      })
      if (refusal !== undefined)
        show({
          tone: 'destructive',
          title: t('linksNotAdded', { title: record.title }),
          detail: linkRefusalText(t, refusal),
        })
      await refresh()
    })
  }
  return {
    pages,
    noteOf: (item: LinkedItem) => notes.get(idOfLink(item)),
    refresh,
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
        // Somebody else was faster.
        if (refusal !== undefined && refusal !== 'gone') {
          const reason = linkRefusalText(t, refusal)
          note(id, { error: reason })
          if (!isOnScreen())
            show({
              tone: 'destructive',
              title: t('linksNotRemoved', { title: record.title }),
              detail: reason,
            })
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
