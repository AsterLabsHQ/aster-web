import { useLocale } from '@aster/i18n'
import { useMessages } from '@aster/i18n/spaces'
import { useOnScreen, usePages, useQueue } from '@aster/platform'
import {
  ActionList,
  EmptyState,
  LoadMore,
  PageBody,
  PageHeader,
  PlaceSkeleton,
  SpaceIcon,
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
import { useRecycled } from '../use-recycled'

type Note = { readonly pending?: string; readonly error?: string }

function SectionBody({
  state,
  failure,
  onRetry,
  children,
}: {
  // Says which of the two lists is missing.
  readonly failure: string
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
        title={failure}
        description={t('invitationFailedDetail')}
        action={
          onRetry ? { label: t('drawerRetry'), onClick: onRetry } : undefined
        }
      />
    )
  return children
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
  const moreLabels = {
    load: t('inboxMore'),
    failed: t('inboxMoreFailed'),
    all: t('inboxMoreAll'),
  }
  const isOnScreen = useOnScreen()
  const enqueue = useQueue()
  const { announceRestored, announceRefused } = useRecycled(places.api)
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
  // Both lists stay after that, so the focus stays where the last row was.
  const [restored, setRestored] = useState(false)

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
      readonly refresh: () => Promise<void>
    },
    send: () => Promise<Item | RecycleRefusal>,
    open: (restored: Item) => void,
  ) {
    updateNotes(setNote, item.id, { pending: t('recycleRestoring') })
    void enqueue(async () => {
      const result = await send()
      if (typeof result === 'string') {
        updateNotes(setNote, item.id, { error: recycleRefusalText(t, result) })
        if (!isOnScreen()) announceRefused(item.name, result)
        if (result === 'stale' || result === 'gone' || result === 'forbidden')
          void pages.refresh()
        return
      }
      setRestored(true)
      pages.change((page) => ({
        ...page,
        items: page.items.filter((one) => one.id !== item.id),
      }))
      updateNotes(setNote, item.id, undefined)
      // The next one does not wait for the lists.
      void announceRestored(result, open)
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
  const nothing =
    !restored &&
    !spacesPages.more &&
    !projectsPages.more &&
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
      ) : nothing ? (
        <EmptyState
          level={2}
          icon="RefreshCw"
          title={t('recycleEmpty')}
          description={t('recycleEmptyDetail')}
        />
      ) : (
        <PageBody>
          <div className="flex flex-col gap-6">
            <SectionBody
              state={spacesPages.answer.state}
              failure={t('recycleSpacesFailed')}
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
                footer={
                  <LoadMore
                    empty={spaceRows.length === 0}
                    more={spacesPages.more}
                    labels={moreLabels}
                  />
                }
              />
            </SectionBody>
            <SectionBody
              state={projectsPages.answer.state}
              failure={t('recycleProjectsFailed')}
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
                footer={
                  <LoadMore
                    empty={projectRows.length === 0}
                    more={projectsPages.more}
                    labels={moreLabels}
                  />
                }
              />
            </SectionBody>
          </div>
        </PageBody>
      )}
    </>
  )
}
