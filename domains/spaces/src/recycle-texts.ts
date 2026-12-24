import type { useMessages } from '@aster/i18n'
import type { ToastMessage } from '@aster/ui'
import type { RecycleRefusal } from './data/recycle-bin'

type Translate = ReturnType<typeof useMessages>

export function recycleRefusalText(t: Translate, refusal: RecycleRefusal) {
  switch (refusal) {
    case 'forbidden':
      return t('recycleForbidden')
    case 'gone':
      return t('recycleGone')
    case 'stale':
      return t('recycleStale')
    case 'nameMismatch':
      return t('recycleNameMismatch')
    case 'linked':
      return t('recycleLinked')
    case 'failed':
      return t('recordFailed')
  }
}

// Announces a recycled place with an Undo action that outlives the originating page.
export function showMovedToast<Item extends { readonly name: string }>({
  t,
  show,
  refresh,
  name,
  restore,
  open,
}: {
  readonly t: Translate
  readonly show: (message: ToastMessage) => string
  readonly refresh: () => Promise<void>
  readonly name: string
  readonly restore: () => Promise<Item | RecycleRefusal>
  readonly open: (item: Item) => void
}) {
  show({
    title: t('recycleMoved', { name }),
    action: {
      label: t('recycleUndo'),
      onSelect: () => {
        void (async () => {
          const restored = await restore()
          if (typeof restored === 'string') {
            show({
              tone: 'destructive',
              title: t('recycleRestoreFailed', { name }),
              detail: recycleRefusalText(t, restored),
            })
            return
          }
          void refresh()
          show({
            tone: 'success',
            title: t('recycleRestored', { name: restored.name }),
            action: {
              label: t('createOpen'),
              onSelect: () => {
                open(restored)
              },
            },
          })
        })()
      },
    },
  })
}
