import {
  usePages,
  useQueue,
  useRefreshOf,
  type CancellationSignal,
} from '@aster/platform'
import { useWorkspaceRefresh } from './places'
import type { RecycleBinPage, RecycleRefusal } from './recycle-bin'

export type ArchiveTab = 'archived' | 'deleted'

export type ArchiveItem = {
  readonly id: string
  readonly title: string
  readonly typeId: string
  readonly displayCode: string | undefined
  readonly at: string
  readonly actor: string | undefined
  readonly canRestore: boolean
  // The item revision in the archive, the deletion revision in the recycle bin.
  readonly revision: string
}

export type RestoreRefusal =
  | Extract<RecycleRefusal, 'stale' | 'forbidden' | 'gone' | 'failed'>
  | 'unarchiveBlocked'
  | 'restoreBlocked'

export type ArchiveApi = {
  // Null when access to the project or the bin has gone.
  readonly list: (
    projectId: string,
    tab: ArchiveTab,
    cursor: string | undefined,
    signal: CancellationSignal,
  ) => Promise<RecycleBinPage<ArchiveItem> | null>
  readonly restore: (
    projectId: string,
    tab: ArchiveTab,
    item: Pick<ArchiveItem, 'id' | 'revision'>,
  ) => Promise<{ readonly archivedAt?: string } | RestoreRefusal>
}

type Page = RecycleBinPage<ArchiveItem> & { readonly denied: boolean }

const archiveName = (projectId: string, tab: ArchiveTab) => ({
  kind: 'window' as const,
  name: ['project-archive', projectId, tab],
})

export function useArchive(
  api: ArchiveApi,
  projectId: string,
  tab: ArchiveTab,
) {
  const enqueue = useQueue()
  const refreshWorkspace = useWorkspaceRefresh(projectId)
  const refreshOf = useRefreshOf()
  const pages = usePages<Page>({
    ...archiveName(projectId, tab),
    staleTime: 0,
    read: async (cursor: string | undefined, signal: CancellationSignal) => {
      const page = await api.list(projectId, tab, cursor, signal)
      return page === null
        ? { items: [], denied: true }
        : { ...page, denied: false }
    },
  })

  function restore(item: ArchiveItem) {
    return enqueue(async () => {
      const result = await api.restore(projectId, tab, item)
      if (
        typeof result !== 'string' ||
        result === 'gone' ||
        result === 'forbidden'
      )
        pages.change((page) => ({
          ...page,
          items: page.items.filter((one) => one.id !== item.id),
        }))
      if (result === 'forbidden' || result === 'gone') void refreshWorkspace()
      if (result === 'stale' || result === 'gone' || result === 'forbidden')
        await pages.refresh()
      if (typeof result !== 'string' && result.archivedAt !== undefined)
        void refreshOf(archiveName(projectId, 'archived'))
      return result
    })
  }
  return { pages, restore }
}
