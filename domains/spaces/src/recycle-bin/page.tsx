import { useLocale, useMessages } from '@aster/i18n'
import { usePages, useQueue, useRefresh } from '@aster/platform'
import {
  ActionList,
  Button,
  EmptyState,
  PageBody,
  PageHeader,
  PlaceSkeleton,
  SpaceIcon,
  useToast,
  type ActionRow,
} from '@aster/ui'
import { FolderKanban } from '@aster/ui/icons'
import { useLayoutEffect, useState, type ReactNode } from 'react'
import { useSpaces } from '../data/places'
import {
  recycledProjectsReading,
  recycledSpacesReading,
  type RecycleBinApi,
  type RecycleBinPage as BinPage,
  type RecycleRefusal,
  type RecycledProject,
  type RecycledSpace,
} from '../data/recycle-bin'
import { spaceIcon, type Places } from '../places'
import { recycleRefusalText } from '../recycle-texts'

type Note = { readonly pending?: string; readonly error?: string }

function SectionBody({
  state,
  onRetry,
  children,
}: {
  readonly state: 'loading' | 'failed' | 'ready'
  readonly onRetry?: (() => void) | undefined
  readonly children: ReactNode
}) {
  const t = useMessages()
  if (state === 'loading') return <PlaceSkeleton label={t('placesLoading')} />
  if (state === 'failed')
    return (
      <EmptyState
        level={2}
        icon="CircleAlert"
        title={t('placesFailed')}
        description={t('invitationFailedDetail')}
        action={
          onRetry ? { label: t('drawerRetry'), onClick: onRetry } : undefined
        }
      />
    )
  return children
}

function MoreButton({
  more,
}: {
  readonly more:
    | {
        readonly busy: boolean
        readonly failed: boolean
        readonly onLoad: () => void
      }
    | undefined
}) {
  const t = useMessages()
  return (
    more && (
      <Button variant="ghost" disabled={more.busy} onClick={more.onLoad}>
        {more.failed ? t('inboxMoreFailed') : t('inboxMore')}
      </Button>
    )
  )
}

export function RecycleBinPage({
  places,
  api,
}: {
  readonly places: Places
  readonly api: RecycleBinApi
}) {
  const t = useMessages()
  const locale = useLocale()
  const refresh = useRefresh()
  const enqueue = useQueue()
  const { show } = useToast()
  const title = t('recycleBin')
  const { onTitle, sidebarButton } = places
  useLayoutEffect(() => {
    onTitle(title)
  }, [onTitle, title])

  const spacesPages = usePages(recycledSpacesReading(api))
  const projectsPages = usePages(recycledProjectsReading(api))
  const activeSpaces = useSpaces(places.api)
  const [spaceNotes, setSpaceNotes] = useState<ReadonlyMap<string, Note>>(
    new Map(),
  )
  const [projectNotes, setProjectNotes] = useState<ReadonlyMap<string, Note>>(
    new Map(),
  )
  const [emptyFocus, setEmptyFocus] = useState<object>()

  const dateFormatter = new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
  })
  const formatDate = (iso: string) => dateFormatter.format(new Date(iso))

  function updateNotes(
    set: typeof setSpaceNotes,
    id: string,
    next: Note | undefined,
  ) {
    set((all) => {
      const updated = new Map(all)
      if (next === undefined) updated.delete(id)
      else updated.set(id, next)
      return updated
    })
  }

  function restore<Item extends { readonly id: string; readonly name: string }>(
    setNote: typeof setSpaceNotes,
    item: Item,
    pages: {
      readonly change: (
        update: (page: BinPage<Item>, index: number) => BinPage<Item>,
      ) => void
    },
    send: () => Promise<Item | RecycleRefusal>,
    open: (restored: Item) => void,
  ) {
    updateNotes(setNote, item.id, { pending: t('recycleRestoring') })
    void enqueue(async () => {
      const result = await send()
      if (typeof result === 'string') {
        updateNotes(setNote, item.id, { error: recycleRefusalText(t, result) })
        if (result === 'stale' || result === 'gone' || result === 'forbidden')
          void refresh()
        return
      }
      pages.change((page) => ({
        ...page,
        items: page.items.filter((one) => one.id !== item.id),
      }))
      updateNotes(setNote, item.id, undefined)
      const remaining =
        spacesPages.get().reduce((n, p) => n + p.items.length, 0) +
        projectsPages.get().reduce((n, p) => n + p.items.length, 0)
      if (remaining === 0) setEmptyFocus({})
      void refresh()
      show({
        tone: 'success',
        title: t('recycleRestored', { name: result.name }),
        action: {
          label: t('createOpen'),
          onSelect: () => {
            open(result)
          },
        },
      })
    })
  }

  const spaceItems: readonly RecycledSpace[] =
    spacesPages.answer.state === 'ready'
      ? spacesPages.answer.value.flatMap((page) => page.items)
      : []
  const projectItems: readonly RecycledProject[] =
    projectsPages.answer.state === 'ready'
      ? projectsPages.answer.value.flatMap((page) => page.items)
      : []

  const bothLoading =
    spacesPages.answer.state === 'loading' &&
    projectsPages.answer.state === 'loading'
  const bothEmpty =
    spacesPages.answer.state === 'ready' &&
    projectsPages.answer.state === 'ready' &&
    spaceItems.length === 0 &&
    projectItems.length === 0

  const defaultSpaceIcon = spaceIcon(undefined)
  const spaceRows: readonly ActionRow[] = spaceItems.map((item) => ({
    id: item.id,
    mark: <SpaceIcon icon={defaultSpaceIcon} />,
    name: item.name,
    detail:
      item.deletedAt !== undefined
        ? t('recycleDeletedOn', { date: formatDate(item.deletedAt) })
        : undefined,
    actionLabel: t('recycleRestore'),
    actionAriaLabel: t('recycleRestoreOne', { name: item.name }),
    ...spaceNotes.get(item.id),
    onAction: () => {
      restore(
        setSpaceNotes,
        item,
        spacesPages,
        () => api.restoreSpace(item.id, item.revision),
        (restored) => {
          places.links.space(restored.id).onFollow()
        },
      )
    },
  }))

  function projectDetail(item: RecycledProject) {
    const spaceName =
      activeSpaces.state === 'ready'
        ? activeSpaces.value.find(({ id }) => id === item.spaceId)?.name
        : undefined
    const date =
      item.deletedAt !== undefined ? formatDate(item.deletedAt) : undefined
    if (spaceName !== undefined && date !== undefined)
      return t('recycleProjectMeta', { space: spaceName, date })
    return date !== undefined ? t('recycleDeletedOn', { date }) : spaceName
  }

  const projectRows: readonly ActionRow[] = projectItems.map((item) => ({
    id: item.id,
    mark: <FolderKanban />,
    name: item.name,
    detail: projectDetail(item),
    actionLabel: t('recycleRestore'),
    actionAriaLabel: t('recycleRestoreOne', { name: item.name }),
    ...projectNotes.get(item.id),
    onAction: () => {
      restore(
        setProjectNotes,
        item,
        projectsPages,
        () => api.restoreProject(item.id, item.revision),
        (restored) => {
          places.links.project(restored.spaceId, restored.id).onFollow()
        },
      )
    },
  }))

  return (
    <>
      <PageHeader title={title} sidebarButton={sidebarButton} />
      {bothLoading ? (
        <PlaceSkeleton label={t('placesLoading')} />
      ) : bothEmpty ? (
        <EmptyState
          level={2}
          icon="RefreshCw"
          title={t('recycleEmpty')}
          description={t('recycleEmptyDetail')}
          focusRequest={emptyFocus}
        />
      ) : (
        <PageBody>
          <div className="flex flex-col gap-6">
            <SectionBody
              state={spacesPages.answer.state}
              onRetry={
                spacesPages.answer.state === 'failed'
                  ? spacesPages.answer.onRetry
                  : undefined
              }
            >
              <ActionList
                title={t('shellSpaces')}
                label={t('shellSpaces')}
                rows={spaceRows}
                empty={t('recycleSpacesEmpty')}
                footer={<MoreButton more={spacesPages.more} />}
              />
            </SectionBody>
            <SectionBody
              state={projectsPages.answer.state}
              onRetry={
                projectsPages.answer.state === 'failed'
                  ? projectsPages.answer.onRetry
                  : undefined
              }
            >
              <ActionList
                title={t('shellProjects')}
                label={t('shellProjects')}
                rows={projectRows}
                empty={t('recycleProjectsEmpty')}
                footer={<MoreButton more={projectsPages.more} />}
              />
            </SectionBody>
          </div>
        </PageBody>
      )}
    </>
  )
}
