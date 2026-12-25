import { useMessages } from '@aster/i18n/project-settings'
import type { Answer } from '@aster/platform'
import { ItemPanel, PageBody, Tab, TabList, TabPanel, Tabs } from '@aster/ui'
import type { ReactNode } from 'react'
import type { ProjectSettings, ProjectSettingsApi } from './api'
import { DraftBar } from './publish/draft-bar'
import { sections } from './sections'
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
  section,
  onSection,
  frame,
}: {
  readonly api: ProjectSettingsApi
  readonly project: { readonly id: string; readonly name: string }
  // The section that the address names.
  readonly section: string | undefined
  readonly onSection: (id: string) => void
  readonly frame: SettingsFrame
}) {
  const t = useMessages()
  const { answer, ...actions } = useProjectSettings(api, id)
  const shown = sections.find((one) => one.id === section) ?? sections[0]
  return frame({
    title: t('settingsOf', { name }),
    answer,
    children: (settings) => (
      <PageBody>
        <DraftBar settings={settings} actions={actions} />
        <Tabs
          variant="section"
          value={shown.id}
          onValueChange={(next) => {
            if (next !== null) onSection(next)
          }}
        >
          <TabList label={t('sections')}>
            {sections.map(({ id: one, text }) => (
              <Tab key={one} value={one}>
                {text(t)}
              </Tab>
            ))}
          </TabList>
          {sections.map(({ id: one, Content }) => (
            <TabPanel key={one} value={one} focusable={false}>
              <ItemPanel>
                <Content
                  api={api}
                  projectId={id}
                  settings={settings}
                  save={actions.save}
                  restore={actions.restore}
                />
              </ItemPanel>
            </TabPanel>
          ))}
        </Tabs>
      </PageBody>
    ),
  })
}
