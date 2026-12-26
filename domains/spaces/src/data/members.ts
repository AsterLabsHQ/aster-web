import type { CancellationSignal, Reading } from '@aster/platform'
import type { Space, Workspace } from './places'

export type SpaceRole = 'admin' | 'member'
export type ProjectRole = 'admin' | 'editor' | 'viewer'
export type Person = {
  readonly id: string
  readonly name: string
  readonly kind?: string
}
export type Member<Role> = Person & {
  readonly role: Role
  readonly kind: string
  readonly disabled: boolean
}
export type MemberRefusal =
  | 'forbidden'
  | 'gone'
  // A space or project always keeps one administrator.
  | 'lastAdmin'
  // Work items still name this person.
  | 'assigned'
  | 'failed'

// Who belongs to a kind of place.
export type Membership<Role> = {
  readonly list: (
    placeId: string,
    signal: CancellationSignal,
  ) => Promise<readonly Member<Role>[]>
  // Those who can still be added.
  readonly candidates: (
    placeId: string,
    signal: CancellationSignal,
  ) => Promise<readonly Person[]>
  // Adds the person, or changes the role.
  readonly set: (
    placeId: string,
    memberId: string,
    role: Role,
  ) => Promise<Member<Role> | MemberRefusal>
  readonly remove: (
    placeId: string,
    memberId: string,
  ) => Promise<MemberRefusal | undefined>
}
export type MembersApi = {
  readonly space: Membership<SpaceRole>
  readonly project: Membership<ProjectRole>
}

type RoleSet<Role> = {
  // The most powerful one first.
  readonly all: readonly Role[]
  // What somebody who is added gets, unless another role is chosen.
  readonly usual: Role
}
const spaceRoles: RoleSet<SpaceRole> = {
  all: ['admin', 'member'],
  usual: 'member',
}
const projectRoles: RoleSet<ProjectRole> = {
  all: ['admin', 'editor', 'viewer'],
  usual: 'editor',
}

// A space or a project whose members are on the screen.
export type Group<Role> = {
  readonly kind: 'space' | 'project'
  readonly id: string
  readonly name: string
  readonly api: Membership<Role>
  readonly roles: RoleSet<Role>
  // This person may change who belongs to it.
  readonly managed: boolean
}

export function membersReading<Role>({
  kind,
  id,
  api,
}: Group<Role>): Reading<readonly Member<Role>[]> {
  return {
    kind: 'metadata',
    staleTime: 0,
    name: ['members', kind, id],
    read: (signal) => api.list(id, signal),
  }
}

export function candidatesReading<Role>({
  kind,
  id,
  api,
}: Group<Role>): Reading<readonly Person[]> {
  return {
    kind: 'metadata',
    staleTime: 0,
    name: ['candidates', kind, id],
    read: (signal) => api.candidates(id, signal),
  }
}

export function spaceGroup(
  api: MembersApi,
  { id, name, role }: Space,
): Group<SpaceRole> {
  return {
    kind: 'space',
    id,
    name,
    api: api.space,
    roles: spaceRoles,
    managed: role === 'admin',
  }
}

export function projectGroup(
  api: MembersApi,
  { project: { id, name }, role }: Workspace,
): Group<ProjectRole> {
  return {
    kind: 'project',
    id,
    name,
    api: api.project,
    roles: projectRoles,
    managed: role === 'admin',
  }
}
