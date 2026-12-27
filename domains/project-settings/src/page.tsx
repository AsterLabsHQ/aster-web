import { useMessages } from '@aster/i18n/project-settings'
import type { Answer } from '@aster/platform'
import { ItemPanel, PageBody, PageSections, type NavTarget } from '@aster/ui'
import type { ReactNode } from 'react'
import type { ProjectSettings, ProjectSettingsApi } from './api'
import { DraftBar } from './publish/draft-bar'
import type { SectionProps } from './section-props'
import { sectionAt, sectionGroups } from './sections'
import { useProjectSettings } from './use-settings'

// The shell puts the page into its frame, with the title and the way back.
export type SettingsFrame = (page: {
  readonly title: string
  readonly answer: Answer<ProjectSettings>
  readonly children: (settings: ProjectSettings) => ReactNode
}) => ReactNode

export function ProjectSettingsPage({
  api,
  automation,
  project: { id, name },
  section,
  linkTo,
  frame,
}: {
  readonly api: ProjectSettingsApi
  readonly automation: SectionProps['automation']
  readonly project: { readonly id: string; readonly name: string }
  // The section that the address names.
  readonly section: string | undefined
  readonly linkTo: (section: string) => NavTarget
  readonly frame: SettingsFrame
}) {
  const t = useMessages()
  const { answer, ...actions } = useProjectSettings(api, id)
  const { id: shown, Content } = sectionAt(section)
  return frame({
    title: t('settingsOf', { name }),
    answer,
    children: (settings) => (
      <PageBody>
        <DraftBar settings={settings} actions={actions} />
        <PageSections
          label={t('sections')}
          groups={sectionGroups.map(({ id: group, text, sections }) => ({
            id: group,
            title: text(t),
            sections: sections.map((one) => ({
              id: one.id,
              text: one.text(t),
              to: { ...linkTo(one.id), current: one.id === shown },
            })),
          }))}
        >
          <ItemPanel>
            <Content
              api={api}
              automation={automation}
              projectId={id}
              settings={settings}
              save={actions.save}
              restore={actions.restore}
            />
          </ItemPanel>
        </PageSections>
      </PageBody>
    ),
  })
}
