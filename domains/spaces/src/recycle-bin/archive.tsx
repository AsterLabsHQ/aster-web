import { currentDay, useMomentTexts } from '@aster/i18n'
import { useMessages } from '@aster/i18n/spaces'
import { useOnScreen } from '@aster/platform'
import {
  ActionList,
  EmptyState,
  EntryIcon,
  LoadMore,
  PageBody,
  PageHeader,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  useToast,
  type ActionRow,
  type ActionListProps,
} from '@aster/ui'
import { useLayoutEffect, useState, type ReactNode } from 'react'
import {
  useArchive,
  type ArchiveApi,
  type ArchiveItem,
  type ArchiveTab,
  type RestoreRefusal,
} from '../data/archive'
import type { Workspace } from '../data/places'
import type { Places } from '../places'
import { recycleRefusalText } from '../recycle-texts'
import { SectionBody } from './section-body'

type ArchiveProps = {
  readonly places: Places
  readonly workspace: Workspace
  readonly api: ArchiveApi
  readonly renderSelection: (props: {
    list: ActionListProps
    source: ArchiveTab
    items: readonly ArchiveItem[]
    configRevision: number
    refresh: () => Promise<readonly ArchiveItem[]>
  }) => ReactNode
}

type Note = Pick<ActionRow, 'pending' | 'error'>

function refusalText(
  t: ReturnType<typeof useMessages>,
  tab: ArchiveTab,
  reason: RestoreRefusal,
) {
  switch (reason) {
    case 'unarchiveBlocked':
      return t('lifecycleUnarchiveBlocked')
    case 'restoreBlocked':
      return t('lifecycleRestoreBlocked')
    case 'forbidden':
      return tab === 'archived'
        ? t('archiveRestoreForbidden')
        : recycleRefusalText(t, reason)
    case 'stale':
    case 'gone':
    case 'failed':
      return recycleRefusalText(t, reason)
  }
}

function Items({
  places,
  workspace: { project, types, modules, role, configRevision },
  renderSelection,
  api,
  tab,
}: ArchiveProps & { readonly tab: ArchiveTab }) {
  const t = useMessages()
  const [today] = useState(currentDay)
  const moment = useMomentTexts(today)
  const { show } = useToast()
  const isOnScreen = useOnScreen()
  const { pages, restore } = useArchive(api, project.id, tab)
  const [notes, setNotes] = useState<ReadonlyMap<string, Note>>(new Map())
  const archived = tab === 'archived'
  const label = t(archived ? 'archiveItems' : 'recycleBin')
  const { answer } = pages
  const parts = answer.state === 'ready' ? answer.value : []
  if (parts.some((part) => part.denied))
    return <EmptyState level={2} icon="EyeOff" title={t('recycleForbidden')} />

  function note(id: string, next?: Note) {
    setNotes((all) => {
      const updated = new Map(all)
      if (next) updated.set(id, next)
      else updated.delete(id)
      return updated
    })
  }

  async function bringBack(item: ArchiveItem) {
    const { id, title: name } = item
    note(id, { pending: t('recycleRestoring') })
    const result = await restore(item)
    if (!isOnScreen()) return
    if (typeof result === 'string') {
      const error = refusalText(t, tab, result)
      if (pages.get().some((part) => part.items.some((one) => one.id === id)))
        note(id, { error })
      else {
        note(id)
        show({
          tone: 'destructive',
          title: t('recycleRestoreFailed', { name }),
          detail: error,
        })
      }
      return
    }
    note(id)
    if (result.archivedAt !== undefined) {
      show({ tone: 'success', title: t('archiveReturned', { name }) })
      return
    }
    show({
      tone: 'success',
      title: t('recycleRestored', { name }),
      action: {
        label: t('createOpen'),
        onSelect: places.links.record(project.spaceId, project.id, id).onFollow,
      },
    })
  }

  function row(item: ArchiveItem): ActionRow {
    const type = types.find((one) => one.id === item.typeId)?.name
    const icon = modules.find((one) => one.typeId === item.typeId)?.icon
    const date = moment(new Date(item.at)).full
    return {
      id: item.id,
      name: item.title,
      to: archived
        ? places.links.record(project.spaceId, project.id, item.id)
        : undefined,
      mark: <EntryIcon icon={icon} />,
      meta:
        type === undefined
          ? item.displayCode
          : item.displayCode === undefined
            ? type
            : t('timelineLinkSummary', {
                value: item.displayCode,
                summary: type,
              }),
      detail: archived
        ? item.actor === undefined
          ? t('archiveWhen', { date })
          : t('archiveBy', { date, actor: item.actor })
        : t('archiveDeletedWhen', {
            date,
            actor: item.actor ?? t('spaceAuditActorUnknown'),
          }),
      ...notes.get(item.id),
      ...(role !== 'viewer' && {
        actionLabel: t('recycleRestore'),
        actionAriaLabel: t('recycleRestoreOne', { name: item.title }),
        onAction: () => {
          void bringBack(item)
        },
      }),
    }
  }
  const items = parts.flatMap((part) => part.items)
  const rows = items.map(row)
  const empty = t(archived ? 'archiveEmpty' : 'archiveBinEmpty')
  const footer = (
    <LoadMore
      empty={rows.length === 0}
      more={pages.more}
      labels={{
        load: t('inboxMore'),
        failed: t('inboxMoreFailed'),
        all: t('inboxMoreAll'),
      }}
    />
  )
  function retry() {
    void pages.refresh()
  }
  return (
    <PageBody>
      <SectionBody
        state={answer.state}
        stale={pages.stale}
        failure={t('placesFailed')}
        onRetry={answer.state === 'failed' ? answer.onRetry : retry}
      >
        {role === 'viewer' || configRevision === undefined ? (
          <ActionList label={label} rows={rows} empty={empty} footer={footer} />
        ) : (
          renderSelection({
            source: tab,
            configRevision,
            items,
            list: { label, rows, empty, footer },
            refresh: async () => {
              await pages.refresh()
              return pages.get().flatMap((part) => part.items)
            },
          })
        )}
      </SectionBody>
    </PageBody>
  )
}

export function ArchivePage({
  places,
  workspace,
  api,
  renderSelection,
}: ArchiveProps) {
  const t = useMessages()
  const [tab, setTab] = useState<ArchiveTab>('archived')
  const title = t('projectArchive')
  const { onTitle, sidebarButton } = places
  useLayoutEffect(() => {
    onTitle(title)
  }, [onTitle, title])
  return (
    <Tabs
      value={tab}
      onValueChange={(next) => {
        if (next === 'archived' || next === 'deleted') setTab(next)
      }}
    >
      <PageHeader
        title={title}
        sidebarButton={sidebarButton}
        tabs={
          <TabList label={title}>
            <Tab value="archived">{t('archiveItems')}</Tab>
            <Tab value="deleted">{t('recycleBin')}</Tab>
          </TabList>
        }
      />
      <TabPanel key={tab} value={tab}>
        {tab === 'deleted' && workspace.role === 'viewer' ? (
          <EmptyState level={2} icon="EyeOff" title={t('archiveBinAccess')} />
        ) : (
          <Items
            places={places}
            workspace={workspace}
            api={api}
            tab={tab}
            renderSelection={renderSelection}
          />
        )}
      </TabPanel>
    </Tabs>
  )
}
