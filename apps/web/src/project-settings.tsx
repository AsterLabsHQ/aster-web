import type { PlaceAt } from './addresses'
import { useMessages } from '@aster/i18n/web'
import { defer } from '@aster/platform'
import { ProjectSettingsPage } from '@aster/project-settings'
import { PlacePage, ProjectGate, ready } from '@aster/spaces'
import { EmptyState } from '@aster/ui'
import { useBlocker, useSearch } from '@tanstack/react-router'
import { useMemo, useState, type ComponentProps } from 'react'
import type { Server } from './server/guard'
import { openProjectSettings } from './server/project-settings'
import { useFrame } from './surroundings'

const route = '/member/s/$spaceId/p/$projectId/settings'

function automationCalls(server: Server, projectId: string) {
  return defer(async () =>
    (await import('./server/automation')).openAutomation(server, projectId),
  )
}

type Guard = ComponentProps<typeof ProjectSettingsPage>['automation']['Guard']
function NavigationGuard({ dirty, children }: ComponentProps<Guard>) {
  const blocker = useBlocker({
    shouldBlockFn: () => dirty,
    disabled: !dirty,
    withResolver: true,
  })
  return children(blocker.status === 'blocked' ? blocker : undefined)
}

// What a project tracks, for its administrators.
export function ProjectSettingsRoute({
  place: { spaceId, projectId },
}: {
  place: PlaceAt<'/s/$spaceId/p/$projectId'>
}) {
  const { places, api, tenantAdmin } = useFrame()
  const t = useMessages()
  const { section } = useSearch({ from: route })
  const [settings] = useState(() => openProjectSettings(api.server))
  const calls = useMemo(
    () => automationCalls(api.server, projectId),
    [api.server, projectId],
  )
  return (
    <ProjectGate places={places} spaceId={spaceId} projectId={projectId}>
      {({ project, role, types }, mark) =>
        role === 'admin' ? (
          <ProjectSettingsPage
            key={projectId}
            api={settings}
            automation={{
              calls,
              applications: tenantAdmin
                ? places.links.organization()
                : undefined,
              defaults: types,
              item: (id) => places.links.record(spaceId, projectId, id),
              Guard: NavigationGuard,
            }}
            project={project}
            section={section}
            linkTo={(next) =>
              places.links.projectSettings(spaceId, projectId, next)
            }
            frame={({ title, answer, children }) => (
              <PlacePage
                places={places}
                title={title}
                kind={t('settings')}
                mark={mark}
                answer={answer}
              >
                {children}
              </PlacePage>
            )}
          />
        ) : (
          <PlacePage
            places={places}
            title={t('settingsOf', { name: project.name })}
            kind={t('settings')}
            mark={mark}
            answer={ready(undefined)}
          >
            {() => (
              <EmptyState
                level={2}
                icon="Settings"
                title={t('projectSettingsAdminOnly')}
                description={t('projectSettingsAdminOnlyDetail')}
              />
            )}
          </PlacePage>
        )
      }
    </ProjectGate>
  )
}
