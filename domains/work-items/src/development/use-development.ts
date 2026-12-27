import { useMessages } from '@aster/i18n/work-items'
import {
  useAnswer,
  useKept,
  useOnScreen,
  useQueue,
  type Reading,
} from '@aster/platform'
import { useToast } from '@aster/ui'
import { useState } from 'react'
import type { RecordPlace } from '../record/api'
import type { DevelopmentApi, DevelopmentLink, NewDevelopmentLink } from './api'
import { developmentRefusal } from './texts'

type Note = { readonly pending?: string; readonly error?: string }

export function useDevelopment(api: DevelopmentApi, place: RecordPlace) {
  const t = useMessages()
  const { show } = useToast()
  const isOnScreen = useOnScreen()
  const enqueue = useQueue()
  const [notes, setNotes] = useState<ReadonlyMap<string, Note>>(new Map())
  const reading: Reading<readonly DevelopmentLink[]> = {
    kind: 'detail',
    name: ['development', place.projectId, place.recordId],
    staleTime: 0,
    read: (signal) => api.list(place, signal),
  }
  const answer = useAnswer({ ...reading, select: (links) => links })
  const { change, refresh } = useKept(reading)

  function note(id: string, next: Note) {
    setNotes((all) => new Map(all).set(id, next))
  }
  // Resolves to the reason when the server refuses. The changes of one person go one after
  // the other.
  function add(link: NewDevelopmentLink) {
    return enqueue(async () => {
      const refusal = await api.add(place, link)
      if (refusal === undefined) {
        await refresh()
        return undefined
      }
      return developmentRefusal(t, refusal)
    })
  }
  async function undo({ kind, url, title, state }: DevelopmentLink) {
    const reason = await add({ kind, url, title, ...(state && { state }) })
    if (reason !== undefined)
      show({
        tone: 'destructive',
        title: t('linksNotAdded', { title }),
        detail: reason,
      })
  }
  return {
    answer,
    noteOf: (id: string) => notes.get(id),
    add,
    remove: (link: DevelopmentLink) => {
      const { id, title } = link
      note(id, { pending: t('linksRemoving') })
      void enqueue(async () => {
        const refusal = await api.remove(place, id)
        if (refusal !== undefined) {
          const detail = developmentRefusal(t, refusal)
          note(id, { error: detail })
          if (!isOnScreen())
            show({
              tone: 'destructive',
              title: t('linksNotRemoved', { title }),
              detail,
            })
          return
        }
        change((all) => all.filter((one) => one.id !== id))
        note(id, {})
        show({
          title: t('linksRemoved', { title }),
          action: {
            label: t('recycleUndo'),
            onSelect: () => {
              void undo(link)
            },
          },
        })
      })
    },
  }
}
