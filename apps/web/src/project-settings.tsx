import type { PlaceAt } from './addresses'
import { useMessages } from '@aster/i18n/web'
import { ProjectSettingsPage } from '@aster/project-settings'
import { PlacePage, ProjectGate, ready } from '@aster/spaces'
import { EmptyState } from '@aster/ui'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useState } from 'react'
import { openProjectSettings } from './server/project-settings'
import { useFrame } from './surroundings'

const address = '/s/$spaceId/p/$projectId/settings'
const route = `/member${address}` as const

// What a project tracks, for its administrators.
export function ProjectSettingsRoute({
  place: { spaceId, projectId },
}: {
  place: PlaceAt<'/s/$spaceId/p/$projectId'>
}) {
  const { places, api } = useFrame()
  const t = useMessages()
  const { section } = useSearch({ from: route })
  const navigate = useNavigate({ from: address })
  const [settings] = useState(() => openProjectSettings(api.server))
  return (
    <ProjectGate places={places} spaceId={spaceId} projectId={projectId}>
      {({ project, role }, mark) =>
        role === 'admin' ? (
          <ProjectSettingsPage
            key={projectId}
            api={settings}
            project={project}
            section={section}
            onSection={(next) => {
              void navigate({ search: { section: next } })
            }}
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
