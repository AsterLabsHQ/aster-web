import {
  useOnScreen,
  usePages,
  useQueue,
  useRefreshOf,
  type CancellationSignal,
} from '@aster/platform'
import type { PanoramaView, Refusal } from './api'

export type Deleted = Pick<
  PanoramaView,
  'id' | 'name' | 'revision' | 'visibility'
> & {
  readonly deletedAt: string
}
export type BinApi = {
  readonly list: (
    spaceId: string,
    cursor: string | undefined,
    signal: CancellationSignal,
  ) => Promise<{
    readonly items: readonly Deleted[]
    readonly nextCursor?: string
  }>
  readonly restore: (
    spaceId: string,
    id: string,
    revision: string,
  ) => Promise<PanoramaView | Refusal>
}
export function useDeleted(api: BinApi, spaceId: string) {
  const enqueue = useQueue()
  const present = useOnScreen()
  const refresh = useRefreshOf()
  const pages = usePages({
    kind: 'detail',
    name: ['panorama-bin', spaceId],
    staleTime: 0,
    read: (cursor, signal) => api.list(spaceId, cursor, signal),
  })
  function restore(
    { id, revision }: Deleted,
    done: (result: PanoramaView | Refusal) => void,
  ) {
    void enqueue(async () => {
      if (!present()) return
      const result = await api.restore(spaceId, id, revision)
      if (typeof result === 'string') {
        if (result === 'stale' || result === 'gone' || result === 'forbidden')
          void pages.refresh()
      } else {
        pages.change((page) => ({
          ...page,
          items: page.items.filter((one) => one.id !== id),
        }))
        void refresh({ kind: 'metadata', name: ['panoramas'] })
        void refresh({ kind: 'detail', name: ['panorama', id] })
      }
      if (present()) done(result)
    })
  }
  return { pages, restore }
}
