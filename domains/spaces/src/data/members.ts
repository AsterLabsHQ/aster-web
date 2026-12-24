import type { CancellationSignal, Reading } from '@aster/platform'

export type SpaceRole = 'admin' | 'member'
export type ProjectRole = 'admin' | 'editor' | 'viewer'
export type Person = { readonly id: string; readonly name: string }
export type Member<Role> = Person & { readonly role: Role }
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

// A space or a project whose members are on the screen.
export type Group<Role> = {
  readonly kind: 'space' | 'project'
  readonly id: string
  readonly name: string
  readonly api: Membership<Role>
  // The most powerful one first.
  readonly roles: readonly Role[]
  // What somebody who is added gets, unless another role is chosen.
  readonly usual: Role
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
