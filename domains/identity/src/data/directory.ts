import type { CancellationSignal, Reading } from '@aster/platform'

export type TenantRole = 'member' | 'admin' | 'owner'
export const tenantRoles: readonly TenantRole[] = ['owner', 'admin', 'member']
type TenantMemberKind = 'human' | 'agent'
type TenantMemberStatus = 'active' | 'suspended' | 'left'

function statusRank(status: TenantMemberStatus): number {
  if (status === 'active') return 0
  if (status === 'suspended') return 1
  return 2
}

export function sortDirectoryMembers(
  members: readonly DirectoryMember[],
  locale: string,
): readonly DirectoryMember[] {
  const collator = new Intl.Collator(locale, { sensitivity: 'base' })
  return [...members].sort(
    (a, b) =>
      statusRank(a.status) - statusRank(b.status) ||
      collator.compare(a.name, b.name),
  )
}

export type DirectoryMember = {
  readonly id: string
  readonly kind: TenantMemberKind
  readonly name: string
  readonly active: boolean
  readonly status: TenantMemberStatus
  readonly tenantRole: TenantRole
  readonly login: string | null
  readonly loginActivated: boolean
  readonly lastLoginAt: string | null
}

export type SetupLink = {
  readonly url: string
  readonly expiresAt: string
}

export type DirectoryRefusal =
  | 'ownerOnly'
  | 'signInAgain'
  | 'forbidden'
  | 'gone'
  | 'loginTaken'
  | 'lastOwner'
  | 'humanOwner'
  | 'lastSpaceAdmin'
  | 'lastProjectAdmin'
  | 'loginRequired'
  | 'inactive'
  | 'loginInvalid'
  | 'nameInvalid'
  | 'failed'

export function directoryRefusal(
  status: number,
  code: string,
): DirectoryRefusal {
  if (status === 403) {
    if (code === 'tenant_owner_required') return 'ownerOnly'
    if (code === 'recent_authentication_required') return 'signInAgain'
    return 'forbidden'
  }
  if (status === 404) return 'gone'
  if (status === 409) {
    switch (code) {
      case 'login_taken':
        return 'loginTaken'
      case 'last_tenant_owner':
        return 'lastOwner'
      case 'owner_requires_human_member':
        return 'humanOwner'
      case 'last_space_admin':
        return 'lastSpaceAdmin'
      case 'last_project_admin':
        return 'lastProjectAdmin'
      case 'member_login_required':
        return 'loginRequired'
      case 'tenant_member_inactive':
        return 'inactive'
      default:
        return 'failed'
    }
  }
  if (status === 400) {
    if (code === 'invalid_login') return 'loginInvalid'
    if (code === 'invalid_tenant_member_name') return 'nameInvalid'
    return 'failed'
  }
  return 'failed'
}

export type DirectoryApi = {
  // `null`: the caller does not have permission to view organization members.
  readonly list: (
    signal: CancellationSignal,
  ) => Promise<readonly DirectoryMember[] | null>
  readonly create: (member: {
    readonly name: string
    readonly login: string
  }) => Promise<DirectoryMember | DirectoryRefusal>
  readonly setActive: (
    memberId: string,
    active: boolean,
  ) => Promise<DirectoryMember | DirectoryRefusal>
  readonly setRole: (
    memberId: string,
    role: TenantRole,
  ) => Promise<DirectoryMember | DirectoryRefusal>
  readonly setLogin: (
    memberId: string,
    login: string,
  ) => Promise<DirectoryMember | DirectoryRefusal>
  readonly issuePasswordSetup: (
    memberId: string,
  ) => Promise<SetupLink | DirectoryRefusal>
  readonly copy: (text: string) => Promise<boolean>
}

export function directoryReading(
  api: DirectoryApi,
): Reading<readonly DirectoryMember[] | null> {
  return {
    kind: 'metadata',
    staleTime: 0,
    name: ['directory'],
    read: (signal) => api.list(signal),
  }
}
