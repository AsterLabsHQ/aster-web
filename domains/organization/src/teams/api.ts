import type { CancellationSignal } from '@aster/platform'

type Named = { readonly id: string; readonly name: string }
type Member = Named & {
  readonly kind: 'human' | 'agent'
  readonly active: boolean
}
type Department = Named & {
  readonly active: boolean
  readonly key: string
  readonly parentKey?: string
}
export type Directory = {
  readonly members: readonly Member[]
  readonly departments: readonly Department[]
  readonly spaces: readonly Named[]
}

export type TeamSummary = Named & {
  readonly visibility: 'members' | 'spaces'
  readonly active: boolean
  readonly revision: number
}
export type Team = TeamSummary & {
  readonly memberIds: readonly string[]
  readonly departmentIds: readonly string[]
  readonly spaceIds: readonly string[]
}

type CreateTeam = Pick<Team, 'name' | 'visibility'> & {
  readonly memberIds: string[]
  readonly departmentIds: string[]
  readonly spaceIds: string[]
}
type UpdateTeam = CreateTeam & Pick<Team, 'revision' | 'active'>

export type TeamRefusal =
  | 'stale'
  | 'members'
  | 'departments'
  | 'spaces'
  | 'invalid'
  | 'gone'
  | 'forbidden'
  | 'failed'

type Read<T> = (signal: CancellationSignal) => Promise<T | null>
export type PlanningTeamsApi = {
  readonly list: Read<readonly TeamSummary[]>
  readonly team: (
    id: string,
    signal: CancellationSignal,
  ) => Promise<Team | null>
  readonly members: Read<Directory['members']>
  readonly departments: Read<Directory['departments']>
  readonly spaces: Read<Directory['spaces']>
  readonly create: (body: CreateTeam) => Promise<Team | TeamRefusal>
  readonly update: (id: string, body: UpdateTeam) => Promise<Team | TeamRefusal>
}
