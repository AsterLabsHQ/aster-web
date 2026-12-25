import { useMessages } from '@aster/i18n/spaces'
import { useForget, useKept, useRefresh } from '@aster/platform'
import { useToast } from '@aster/ui'
import { projectsReading, spacesReading, type SpacesApi } from './data/places'
import type { RecycleRefusal } from './data/recycle-bin'
import { recycleRefusalText } from './recycle-texts'

type Named = { readonly id: string; readonly name: string }
type Way<Item> = {
  readonly restore: () => Promise<Item | RecycleRefusal>
  readonly open: (item: Item) => void
}

// What follows when a space or a project went to the recycle bin or came back.
export function useRecycled(api: SpacesApi) {
  const t = useMessages()
  const { show } = useToast()
  const refresh = useRefresh()
  const forget = useForget()
  const spaces = useKept(spacesReading(api))
  const projects = useKept(projectsReading(api))

  async function announceRestored<Item extends Named>(
    item: Item,
    open: Way<Item>['open'],
  ) {
    // The page behind "Open" has to find it.
    forget()
    await Promise.all([spaces.refresh(), projects.refresh()])
    show({
      tone: 'success',
      title: t('recycleRestored', { name: item.name }),
      action: {
        label: t('createOpen'),
        onSelect: () => {
          open(item)
        },
      },
    })
  }
  function announceRefused(name: string, refusal: RecycleRefusal) {
    show({
      tone: 'destructive',
      title: t('recycleRestoreFailed', { name }),
      detail: recycleRefusalText(t, refusal),
    })
  }
  async function undo<Item extends Named>(
    name: string,
    { restore, open }: Way<Item>,
  ) {
    const restored = await restore()
    if (typeof restored !== 'string') {
      // The recycle bin itself can be on the screen.
      void refresh()
      await announceRestored(restored, open)
      return
    }
    announceRefused(name, restored)
    await refresh()
  }
  return {
    announceRestored,
    announceRefused,
    // The move did not happen, and its dialog is gone.
    announceNotMoved: (name: string, refusal: RecycleRefusal) => {
      show({
        tone: 'destructive',
        title: t('recycleMoveFailed', { name }),
        detail: recycleRefusalText(t, refusal),
      })
    },
    // Takes the place out of the lists at once, also when they cannot be read now.
    // The message outlives the page that it comes from.
    announceMoved: <Item extends Named>(item: Item, way: Way<Item>) => {
      spaces.change((all) => all.filter(({ id }) => id !== item.id))
      projects.change((all) =>
        all.filter(({ id, spaceId }) => id !== item.id && spaceId !== item.id),
      )
      void refresh()
      show({
        title: t('recycleMoved', { name: item.name }),
        action: {
          label: t('recycleUndo'),
          onSelect: () => {
            void undo(item.name, way)
          },
        },
      })
    },
  }
}
