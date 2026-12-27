import type { GroupRefusal, SpaceGroupsApi } from '@aster/spaces/settings'
import { HttpError } from '@aster/transport'
import { connectSpaceGroups } from '@aster/transport/groups'
import { connectPeople } from '@aster/transport/people'
import { settle, type Server } from './guard'

export function groupRefusal(error: unknown): GroupRefusal {
  if (!(error instanceof HttpError))
    return error instanceof Error && error.message === 'TRANSPORT_BODY'
      ? 'invalid'
      : 'failed'
  if (error.status === 403) return 'forbidden'
  if (error.status === 404) return 'gone'
  if (error.status === 409) {
    switch (error.code) {
      case 'stale_permission_group_revision':
      case 'stale_space_department_grant_revision':
        return 'stale'
      case 'last_space_admin':
        return 'lastAdmin'
      case 'permission_group_name_conflict':
        return 'duplicate'
    }
  }
  if (error.status === 400) {
    switch (error.code) {
      case 'invalid_permission_group_name':
        return 'name'
      case 'invalid_permission_group_members':
        return 'members'
      case 'invalid_space_department_grants':
      case 'invalid_permission_group_departments':
        return 'departments'
      default:
        return 'invalid'
    }
  }
  return 'failed'
}

export function openSpaceGroups(
  { token, guard }: Server,
  spaceId: string,
  onLost: () => void,
): SpaceGroupsApi {
  const api = connectSpaceGroups(token)
  const people = connectPeople(token)
  async function checked<Value>(request: Promise<Value>) {
    try {
      return await guard(request)
    } catch (error) {
      if (
        error instanceof HttpError &&
        (error.status === 403 || error.code === 'space_not_found')
      )
        onLost()
      throw error
    }
  }
  const write = settle(checked, groupRefusal)
  return {
    spaceId,
    directory: (signal) => checked(api.listSpaceUserGroups(spaceId, signal)),
    group: (groupId, signal) =>
      checked(api.getSpaceUserGroup({ spaceId, groupId }, signal)),
    members: (signal) => checked(people.listSpaceMembers(spaceId, signal)),
    search: (text, signal) =>
      checked(api.searchSpacePermissionGroupDepartments(spaceId, text, signal)),
    grants: (signal) => checked(api.getSpaceDepartmentGrants(spaceId, signal)),
    usage: (groupId, cursor, signal) =>
      checked(
        api.listSpacePermissionGroupUsage({ spaceId, groupId }, cursor, signal),
      ),
    create: (body) =>
      write(api.createSpaceUserGroup(spaceId, body).then(() => undefined)),
    update: (groupId, body) =>
      write(
        api
          .updateSpaceUserGroup({ spaceId, groupId }, body)
          .then(() => undefined),
      ),
    replace: (body) =>
      write(
        api.replaceSpaceDepartmentGrants(spaceId, body).then(() => undefined),
      ),
  }
}
