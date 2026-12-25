import { useMessages } from '@aster/i18n/project-settings'
import type { Answer } from '@aster/platform'
import { PageBody } from '@aster/ui'
import type { ReactNode } from 'react'
import type { ProjectSettings, ProjectSettingsApi } from './api'
import { FieldsSection } from './fields/section'
import { DraftBar } from './publish/draft-bar'
import { useProjectSettings } from './use-settings'

// The shell puts the page into its frame, with the title and the way back.
export type SettingsFrame = (page: {
  readonly title: string
  readonly answer: Answer<ProjectSettings>
  readonly children: (settings: ProjectSettings) => ReactNode
}) => ReactNode

export function ProjectSettingsPage({
  api,
  project: { id, name },
  frame,
}: {
  readonly api: ProjectSettingsApi
  readonly project: { readonly id: string; readonly name: string }
  readonly frame: SettingsFrame
}) {
  const t = useMessages()
  const { answer, ...actions } = useProjectSettings(api, id)
  return frame({
    title: t('settingsOf', { name }),
    answer,
    children: (settings) => (
      <PageBody>
        <DraftBar settings={settings} actions={actions} />
        <FieldsSection
          settings={settings}
          save={actions.save}
          newId={api.newId}
        />
      </PageBody>
    ),
  })
}
