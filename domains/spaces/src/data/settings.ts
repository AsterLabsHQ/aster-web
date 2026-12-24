import type { CancellationSignal, Reading } from '@aster/platform'
import type { SpaceIconKey } from './places'

export type SpaceSettings = {
  readonly spaceId: string
  readonly name: string
  readonly iconKey: SpaceIconKey
  readonly baseTimeZone: string
  readonly showLateNodes: boolean
  readonly revision: number
}

export type SpaceSettingsUpdate = {
  readonly name: string
  readonly iconKey: SpaceIconKey
  readonly baseTimeZone: string
  readonly showLateNodes: boolean
  readonly expectedRevision: number
}

export type SettingsRefusal =
  'stale' | 'forbidden' | 'gone' | 'invalid' | 'failed'

export type SettingsApi = {
  readonly read: (
    spaceId: string,
    signal: CancellationSignal,
  ) => Promise<SpaceSettings>
  readonly save: (
    spaceId: string,
    body: SpaceSettingsUpdate,
  ) => Promise<SpaceSettings | SettingsRefusal>
}

export function settingsReading(
  api: SettingsApi,
  spaceId: string,
): Reading<SpaceSettings> {
  return {
    kind: 'metadata',
    staleTime: 0,
    name: ['space-settings', spaceId],
    read: (signal) => api.read(spaceId, signal),
  }
}
