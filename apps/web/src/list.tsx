import { useMessages } from '@aster/i18n/web'
import { ProjectGate, useWorkspaceRefresh } from '@aster/spaces'
import { EmptyState, EntryIcon, PageHeader } from '@aster/ui'
import { RecordListPage } from '@aster/work-items'
import {
  useLocation,
  useNavigate,
  useRouter,
  useSearch,
} from '@tanstack/react-router'
import { useEffect, useLayoutEffect, useState } from 'react'
import type { PlaceAt } from './addresses'
import { NewItemPart } from './new-item'
import { part } from './part'
import { openRecordList } from './server/record-list'
import { openRecords } from './server/records'
import { useFrame, type Project } from './surroundings'

const address = '/s/$spaceId/p/$projectId/m/$moduleId'
type ListPlace = PlaceAt<typeof address>

// The table needs no reader of Markdown, so the item loads by itself.
const bring = async () => (await import('./work')).WorkDrawer
const Later = part(bring)

// The item in the drawer, which the address names.
function useOpened() {
  const { record } = useSearch({ from: `/member${address}` })
  const navigate = useNavigate({ from: address })
  const { history } = useRouter()
  const behind = useLocation({ select: ({ state }) => state.listBehind })
  // Going back takes a moment. A second press must not go back twice.
  const [leaving, setLeaving] = useState(false)
  if (leaving && record === undefined) setLeaving(false)
  function open(next: string | undefined) {
    if (next === undefined && behind === true) {
      if (!leaving) history.back()
      setLeaving(true)
      return
    }
    void navigate({
      search: next === undefined ? {} : { record: next },
      // Going back leaves the drawer at once, however many items it showed.
      replace: record !== undefined,
      state: {
        listBehind:
          next !== undefined && (record === undefined || behind === true),
      },
    })
  }
  return [record, open] as const
}

// The items of a module of a project.
export function ListRoute({ place }: { place: ListPlace }) {
  const { places } = useFrame()
  useEffect(() => {
    // It is there before somebody opens an item. Opening one says when it failed.
    bring().catch(() => undefined)
  }, [])
  return (
    <ProjectGate
      places={places}
      spaceId={place.spaceId}
      projectId={place.projectId}
    >
      {(workspace) => <ModuleItems place={place} workspace={workspace} />}
    </ProjectGate>
  )
}

function MissingModule({
  place: { spaceId, projectId },
}: {
  place: ListPlace
}) {
  const {
    places: { sidebarButton, onTitle, links },
  } = useFrame()
  const t = useMessages()
  const title = t('placeGone')
  useLayoutEffect(() => {
    onTitle(title)
  }, [onTitle, title])
  return (
    <>
      <PageHeader title={title} sidebarButton={sidebarButton} />
      <EmptyState
        level={2}
        icon="CircleHelp"
        title={title}
        description={t('placeGoneDetail')}
        action={{
          label: t('recordProject'),
          onClick: links.project(spaceId, projectId).onFollow,
        }}
      />
    </>
  )
}

function ModuleItems({
  place,
  workspace: { configRevision, role, types, modules },
}: {
  place: ListPlace
  workspace: Project
}) {
  const { projectId, moduleId } = place
  const { places, api, me } = useFrame()
  const [records] = useState(() => ({
    ...openRecords(api.server),
    ...openRecordList(api.server),
  }))
  const [opened, onOpen] = useOpened()
  const refresh = useWorkspaceRefresh(projectId)
  const module = modules.find(({ id }) => id === moduleId)
  const type = types.find(({ id }) => id === module?.typeId)
  if (!module || !type) return <MissingModule place={place} />
  return (
    <RecordListPage
      api={records}
      projectId={projectId}
      type={type}
      configRevision={configRevision}
      onOutdated={() => {
        void refresh()
      }}
      readOnly={role === 'viewer'}
      me={me}
      title={module.name}
      mark={<EntryIcon icon={module.icon} />}
      sidebarButton={places.sidebarButton}
      onTitle={places.onTitle}
      opened={opened}
      onOpen={onOpen}
      renderNewItem={(state) => (
        <NewItemPart
          api={api}
          projectId={projectId}
          types={[type]}
          me={me}
          open={state.open}
          day={state.day}
          returnFocus={state.returnFocus}
          onClose={state.onClose}
          onCreated={state.onCreated}
          onOpenItem={onOpen}
        />
      )}
      renderItem={(item) => (
        <Later waiting={null}>
          {(WorkDrawer) => <WorkDrawer opened={item} />}
        </Later>
      )}
    />
  )
}
