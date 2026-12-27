import type { Deferred } from '@aster/platform'
import type { NavTarget } from '@aster/ui'
import type { ComponentType, ReactNode } from 'react'
import type { ProjectSettings, ProjectSettingsApi } from './api'
import type { AutomationApi, AutomationDefinition } from './automation/port'
import type { SettingsActions } from './use-settings'

// What every section of the settings gets.
export type SectionProps = {
  readonly api: ProjectSettingsApi
  readonly automation: {
    readonly calls: Deferred<AutomationApi>
    readonly applications: NavTarget | undefined
    readonly defaults: NonNullable<AutomationDefinition['defaults']>
    readonly item: (recordId: string) => NavTarget
    readonly Guard: ComponentType<{
      readonly dirty: boolean
      readonly children: (leave?: {
        proceed: () => void
        reset: () => void
      }) => ReactNode
    }>
  }
  readonly projectId: string
  readonly settings: ProjectSettings
  // Changes the draft. A section that keeps something else does not need it.
  readonly save: SettingsActions['save']
  // Makes an earlier version the draft.
  readonly restore: SettingsActions['restore']
}
