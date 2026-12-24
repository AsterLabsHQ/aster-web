import { EmptyState, PageHeader } from '@aster/ui'
import { useMessages } from '@aster/i18n'
import { ProjectGate, moduleIcon } from '@aster/spaces'
import { RecordListPage } from '@aster/work-items'
import { Suspense, useEffect } from 'react'
import { part } from './part'
import type { Surroundings } from './work'

// The table needs no reader of Markdown, so the item loads by itself.
const bring = async () => (await import('./work')).WorkDrawer
function workPart() {
  return part(bring, () => {
    WorkDrawer = workPart()
  })
}
let WorkDrawer = workPart()

// The items of a module of a project. The address names the item in the drawer.
export function ListRoute({
  projectId,
  moduleId,
  opened,
  onOpen,
  ...around
}: Surroundings & {
  projectId: string
  moduleId: string
  opened: string | undefined
  onOpen: (recordId: string | undefined) => void
}) {
  const { places, api, me, spaceId } = around
  const t = useMessages()
  useEffect(() => {
    // It is there before somebody opens an item. Opening one says when it failed.
    bring().catch(() => undefined)
  }, [])
  return (
    <ProjectGate places={places} spaceId={spaceId} projectId={projectId}>
      {({ role, types, modules }) => {
        const module = modules.find(({ id }) => id === moduleId)
        const type = types.find(({ id }) => id === module?.typeId)
        if (!module || !type)
          return (
            <>
              <PageHeader
                title={t('placeGone')}
                sidebarButton={places.sidebarButton}
              />
              <EmptyState
                level={2}
                icon="CircleHelp"
                title={t('placeGone')}
                description={t('placeGoneDetail')}
                action={{
                  label: t('recordProject'),
                  onClick: places.links.project(spaceId, projectId).onFollow,
                }}
              />
            </>
          )
        return (
          <RecordListPage
            key={module.id}
            api={api.records}
            projectId={projectId}
            type={type}
            readOnly={role === 'viewer'}
            me={me}
            title={module.name}
            mark={moduleIcon(module.icon)}
            sidebarButton={places.sidebarButton}
            onTitle={places.onTitle}
            opened={opened}
            onOpen={onOpen}
            renderItem={(item) => (
              <Suspense fallback={null}>
                <WorkDrawer {...around} opened={item} />
              </Suspense>
            )}
          />
        )
      }}
    </ProjectGate>
  )
}
