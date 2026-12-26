import type { ProjectSettings, ProjectSettingsApi } from './api'
import type { SettingsActions } from './use-settings'

// What every section of the settings gets.
export type SectionProps = {
  readonly api: ProjectSettingsApi
  readonly projectId: string
  readonly settings: ProjectSettings
  // Changes the draft. A section that keeps something else does not need it.
  readonly save: SettingsActions['save']
  // Makes an earlier version the draft.
  readonly restore: SettingsActions['restore']
}
