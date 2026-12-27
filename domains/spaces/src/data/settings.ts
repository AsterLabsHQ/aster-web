import type { CancellationSignal, Reading } from '@aster/platform'
import type { Member, SpaceRole } from './members'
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

export type Policy = {
  readonly revision: number
  readonly approverMemberIds: readonly string[]
}

type PolicyWithMembers = Policy & {
  readonly members: readonly Member<SpaceRole>[]
}

// Editing the same list after a background read must keep the original precondition.
export function editApprovers(
  current: Policy,
  draft: Policy | undefined,
  ids: readonly string[],
): Policy | undefined {
  const unchanged =
    ids.length === current.approverMemberIds.length &&
    ids.every((id) => current.approverMemberIds.includes(id))
  return unchanged
    ? undefined
    : {
        revision: draft?.revision ?? current.revision,
        approverMemberIds: ids,
      }
}

export type SettingsApi = {
  readonly readPolicy: (
    spaceId: string,
    signal: CancellationSignal,
  ) => Promise<PolicyWithMembers>
  readonly savePolicy: (
    spaceId: string,
    policy: Policy,
  ) => Promise<Policy | SettingsRefusal>
  readonly read: (
    spaceId: string,
    signal: CancellationSignal,
  ) => Promise<SpaceSettings>
  readonly save: (
    spaceId: string,
    body: SpaceSettingsUpdate,
  ) => Promise<SpaceSettings | SettingsRefusal>
}

export function policyReading(
  api: SettingsApi,
  spaceId: string,
): Reading<PolicyWithMembers> {
  return {
    kind: 'metadata',
    staleTime: 0,
    name: ['space-access-policy', spaceId],
    read: (signal) => api.readPolicy(spaceId, signal),
  }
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
