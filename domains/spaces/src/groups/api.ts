import type { CancellationSignal } from '@aster/platform'
import type { Member, SpaceRole } from '../data/members'

export type Department = {
  readonly id: string
  readonly name: string
}

export type Directory = {
  readonly departmentGrantRevision?: number
  readonly systemGroups: readonly {
    readonly id: SpaceRole
    readonly memberIds: readonly string[]
    readonly departments?: readonly Department[]
  }[]
  readonly customGroups: readonly {
    readonly id: string
    readonly name: string
    readonly active: boolean
    readonly memberCount: number
  }[]
}
export type CustomGroup = {
  readonly id: string
  readonly revision: number
  readonly name: string
  readonly active: boolean
  readonly memberIds: readonly string[]
  readonly departments?: readonly Department[]
}

export type Grants = {
  readonly revision: number
  readonly adminDepartmentIds: string[]
  readonly memberDepartmentIds: string[]
}

export type Rule = {
  readonly typeName?: string
  readonly targetKind: 'work_item_type' | 'visibility_rule' | 'field' | 'module'
  readonly targetName: string
  readonly permission:
    | 'type_read'
    | 'conditional_row_visibility'
    | 'field_read'
    | 'field_write'
    | 'module_visibility'
    | 'create'
    | 'update'
    | 'batch_update'
    | 'export'
    | 'team_work_time'
    | 'team_workload'
    | 'transition'
    | 'archive'
    | 'restore'
    | 'delete'
    | 'recover'
}
export type Source = {
  readonly id: string
  readonly name: string
  readonly kind: 'project' | 'template'
  readonly state: 'draft' | 'published' | 'current'
  readonly revision: number
  readonly references: readonly Rule[]
}

export type GroupRefusal =
  | 'stale'
  | 'lastAdmin'
  | 'duplicate'
  | 'name'
  | 'members'
  | 'departments'
  | 'forbidden'
  | 'gone'
  | 'invalid'
  | 'failed'

type NewGroup = {
  readonly name: string
  readonly memberIds: string[]
  readonly departmentIds: string[]
}
type ChangeGroup = NewGroup & {
  readonly revision: number
  readonly active: boolean
}

export type Saved = Promise<GroupRefusal | undefined>

// One connection belongs to one space. Losing administration on any call hides the page.
export type SpaceGroupsApi = {
  readonly spaceId: string
  readonly directory: (signal: CancellationSignal) => Promise<Directory>
  readonly group: (
    groupId: string,
    signal: CancellationSignal,
  ) => Promise<CustomGroup>
  readonly members: (
    signal: CancellationSignal,
  ) => Promise<readonly Member<SpaceRole>[]>
  readonly search: (
    text: string,
    signal: CancellationSignal,
  ) => Promise<readonly Department[]>
  readonly grants: (signal: CancellationSignal) => Promise<Grants>
  readonly usage: (
    groupId: string,
    cursor: string | undefined,
    signal: CancellationSignal,
  ) => Promise<{
    readonly items: readonly Source[]
    readonly nextCursor?: string
  }>
  readonly create: (body: NewGroup) => Saved
  readonly update: (groupId: string, body: ChangeGroup) => Saved
  readonly replace: (body: Grants) => Saved
}
