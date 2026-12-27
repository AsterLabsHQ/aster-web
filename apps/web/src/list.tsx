import { useMessages } from '@aster/i18n/web'
import { ProjectGate, useWorkspaceRefresh } from '@aster/spaces'
import { EmptyState, EntryIcon, PageHeader } from '@aster/ui'
import {
  RecordListPage,
  type RecordListPageProps,
  useSavedViews,
} from '@aster/work-items'
import {
  Navigate,
  useLocation,
  useNavigate,
  useRouter,
  useSearch,
} from '@tanstack/react-router'
import { useEffect, useLayoutEffect, useState } from 'react'
import { moduleAddress, viewAddress, type PlaceAt } from './addresses'
import { creationTypes } from './creation'
import { NewItemPart } from './new-item'
import { PlaceLoading } from './page-states'
import { part } from './part'
import { openChanges } from './server/changes'
import { openFiles } from './server/files'
import { openExport } from './server/export'
import { openImport } from './server/import'
import { openRecordList, openSavedViews } from './server/record-list'
import { openEdits } from './server/records'
import { openSprintChoices } from './server/sprint-choices'
import { useFrame, type Project } from './surroundings'

type ListPlace = PlaceAt<typeof moduleAddress> | PlaceAt<typeof viewAddress>
type Module = Project['modules'][number]

// The table needs no reader of Markdown, so the item loads by itself.
const bring = async () => (await import('./work')).WorkDrawer
const Later = part(bring)

function useListAddress(place: ListPlace) {
  const { spaceId, projectId } = place
  const search = useSearch({
    from:
      'viewId' in place ? `/member${viewAddress}` : `/member${moduleAddress}`,
  })
  const { record } = search
  const all = 'all' in search ? search.all : undefined
  const quickFilterIds =
    'quickFilterIds' in search ? search.quickFilterIds : undefined
  const navigate = useNavigate()
  const { history } = useRouter()
  const { listBehind, focusView } = useLocation({
    select: ({ state }) => state,
  })
  // Going back takes a moment. A second press must not go back twice.
  const [leaving, setLeaving] = useState(false)
  if (leaving && record === undefined) setLeaving(false)
  function open(next: string | undefined) {
    if (next === undefined && listBehind === true) {
      if (!leaving) history.back()
      setLeaving(true)
      return
    }
    // Going back leaves the drawer at once, however many items it showed.
    const options = {
      replace: record !== undefined,
      state: {
        listBehind:
          next !== undefined && (record === undefined || listBehind === true),
      },
    }
    if ('viewId' in place)
      void navigate({
        ...options,
        to: viewAddress,
        params: place,
        search: { quickFilterIds, record: next },
      })
    else
      void navigate({
        ...options,
        to: moduleAddress,
        params: place,
        search: { all, record: next },
      })
  }
  function showView(viewId: string) {
    void navigate({
      to: viewAddress,
      params: { spaceId, projectId, viewId },
      search: {},
      state: { focusView: true },
    })
  }
  function showAll(module: Module) {
    void navigate({
      to: moduleAddress,
      params: { spaceId, projectId, moduleId: module.id },
      search: module.defaultViewId === undefined ? {} : { all: '1' },
      state: { focusView: true },
    })
  }
  function changeQuickFilters(ids: readonly string[]) {
    if ('viewId' in place)
      void navigate({
        to: viewAddress,
        params: place,
        search: {
          quickFilterIds: ids.length > 0 ? ids.join(',') : undefined,
          record,
        },
        replace: record !== undefined,
      })
  }
  return {
    record,
    open,
    showView,
    showAll,
    all,
    focusView,
    quick: quickFilterIds?.split(',') ?? [],
    changeQuickFilters,
  }
}

export function ListRoute({ place }: { place: ListPlace }) {
  const { places, api, runBeside } = useFrame()
  const [records] = useState(() => ({
    exports: openExport(api.server, runBeside),
    imports: openImport(api.server, runBeside),
    ...openEdits(api.server),
    ...openChanges(api.server),
    ...openSprintChoices(api.server),
    files: openFiles(api.server),
    ...openRecordList(api.server),
    ...openSavedViews(api.server),
  }))
  const views = useSavedViews(
    records,
    place.projectId,
    'viewId' in place ? place.viewId : undefined,
  )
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
      {(workspace) => (
        <ModuleItems
          place={place}
          workspace={workspace}
          records={records}
          answer={views}
        />
      )}
    </ProjectGate>
  )
}

function ListNotice({
  title,
  message,
  label,
  onClick,
  failed = false,
}: {
  title: string
  message: string
  label: string
  onClick: () => void
  failed?: boolean
}) {
  const {
    places: { sidebarButton, onTitle },
  } = useFrame()
  const t = useMessages()
  useLayoutEffect(() => {
    onTitle(title)
  }, [onTitle, title])
  return (
    <>
      <PageHeader title={title} sidebarButton={sidebarButton} />
      <EmptyState
        level={2}
        icon={failed ? 'CircleAlert' : 'CircleHelp'}
        title={message}
        description={t(failed ? 'invitationFailedDetail' : 'placeGoneDetail')}
        action={{ label, onClick }}
      />
    </>
  )
}

function ModuleItems({
  place,
  workspace,
  records,
  answer,
}: {
  place: ListPlace
  workspace: Project
  records: RecordListPageProps['api']
  answer: ReturnType<typeof useSavedViews>
}) {
  const { configRevision, role, types, modules, project } = workspace
  const { spaceId, projectId } = place
  const { places, api, me } = useFrame()
  const address = useListAddress(place)
  const t = useMessages()
  const refresh = useWorkspaceRefresh(projectId)
  const [unavailable, setUnavailable] = useState(false)
  const [focus] = useState(() => (address.focusView === true ? {} : undefined))
  if (answer.state === 'loading') return <PlaceLoading />
  if (answer.state === 'failed')
    return (
      <ListNotice
        failed
        title={project.name}
        message={t('placesFailed')}
        label={t('drawerRetry')}
        onClick={answer.onRetry}
      />
    )
  const { views, current } = answer.value
  const direct = 'viewId' in place
  const module = direct
    ? (modules.find(
        (entry) => entry.typeId === current?.typeId && entry.hidden !== true,
      ) ?? modules.find((entry) => entry.typeId === current?.typeId))
    : modules.find((entry) => entry.id === place.moduleId)
  const type = types.find(({ id }) => id === module?.typeId)
  const back = places.links.project(spaceId, projectId).onFollow
  if (direct && (unavailable || !current || !type || !module)) {
    // A removed view no longer says which type it belonged to.
    const destination =
      module ??
      modules.find((entry) => entry.defaultViewId === place.viewId) ??
      modules.find(
        (entry) =>
          entry.hidden !== true && types.some(({ id }) => id === entry.typeId),
      )
    function leaveMissing() {
      if (destination) address.showAll(destination)
      else back()
    }
    return (
      <ListNotice
        title={project.name}
        message={t('savedMissing')}
        label={t(destination ? 'savedOpenAll' : 'recordProject')}
        onClick={leaveMissing}
      />
    )
  }
  if (!module || !type)
    return (
      <ListNotice
        title={t('placeGone')}
        message={t('placeGone')}
        label={t('recordProject')}
        onClick={back}
      />
    )
  const ofType = views.filter((view) => view.typeId === type.id)
  const initial = ofType.find((view) => view.id === module.defaultViewId)
  if (!direct && address.all === undefined && initial)
    return (
      <Navigate
        to={viewAddress}
        replace
        params={{ spaceId, projectId, viewId: initial.id }}
        search={{ record: address.record }}
      />
    )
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
      canCreate={creationTypes(workspace).some((entry) => entry.id === type.id)}
      views={{
        items: ofType,
        current,
        canShare: role === 'admin',
        bound:
          current !== undefined &&
          modules.some((entry) => entry.defaultViewId === current.id),
        quick: address.quick,
        onQuickChange: address.changeQuickFilters,
        onSelect: (id) => {
          if (id === undefined) address.showAll(module)
          else address.showView(id)
        },
        onUnavailable: () => {
          setUnavailable(true)
        },
        focus,
      }}
      me={me}
      title={module.name}
      mark={<EntryIcon icon={module.icon} />}
      sidebarButton={places.sidebarButton}
      onTitle={places.onTitle}
      opened={address.record}
      onOpen={address.open}
      renderNewItem={(state) => (
        <NewItemPart
          api={api}
          projectId={projectId}
          types={[type]}
          me={me}
          open={state.open}
          day={state.day}
          preset={state.preset}
          calendarFields={state.calendarFields}
          returnFocus={state.returnFocus}
          onClose={state.onClose}
          onCreated={state.onCreated}
          onOpenItem={address.open}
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
