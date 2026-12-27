import {
  useAnswer,
  type CancellationSignal,
  type Reading,
} from '@aster/platform'
import type { Department, Directory, Source, SpaceGroupsApi } from './api'
import {
  grantDraft,
  groupDraft,
  type GrantDraft,
  type GroupDraft,
} from './form'

export function directoryReading(api: SpaceGroupsApi): Reading<Directory> {
  return {
    kind: 'metadata',
    staleTime: 0,
    name: ['space-groups', api.spaceId],
    read: api.directory,
  }
}

export function groupReading(
  api: SpaceGroupsApi,
  id: string | undefined,
): Reading<GroupDraft> {
  return {
    kind: id === undefined ? 'preview' : 'detail',
    staleTime: 0,
    name: ['space-group', api.spaceId, id],
    read: async (signal) =>
      groupDraft(id === undefined ? undefined : await api.group(id, signal)),
  }
}

export function grantsReading(
  api: SpaceGroupsApi,
  directory: Directory,
): Reading<GrantDraft> {
  return {
    kind: 'preview',
    staleTime: 0,
    name: ['space-group-grants', api.spaceId],
    read: async (signal) => {
      const grants = await api.grants(signal)
      const named =
        (directory.departmentGrantRevision ?? 0) === grants.revision
          ? directory
          : await api.directory(signal)
      return grantDraft(grants, named)
    },
  }
}

export function useMembers(api: SpaceGroupsApi) {
  return useAnswer({
    kind: 'preview',
    staleTime: 0,
    name: ['space-group-members', api.spaceId],
    read: api.members,
    select: (members) => members.filter(({ disabled }) => !disabled),
  })
}

export function useDepartments(api: SpaceGroupsApi, text: string) {
  const result = useAnswer<readonly Department[]>({
    kind: 'preview',
    staleTime: 0,
    name: ['space-group-departments', api.spaceId, text],
    read: (signal) => (text ? api.search(text, signal) : Promise.resolve([])),
    select: (values) => values,
  })
  return {
    matches: result.state === 'ready' ? result.value : [],
    phase: result.state === 'loading' ? ('searching' as const) : result.state,
  }
}

export async function readUsage(
  api: Pick<SpaceGroupsApi, 'usage'>,
  groupId: string,
  signal: CancellationSignal,
) {
  const sources: Source[] = []
  let cursor: string | undefined
  // An empty page may still have a cursor for more authorized source versions.
  do {
    const page = await api.usage(groupId, cursor, signal)
    sources.push(...page.items)
    cursor = page.nextCursor
  } while (cursor !== undefined)
  return sources
}

export function useUsage(api: SpaceGroupsApi, source: GroupDraft['source']) {
  return useAnswer({
    kind: 'preview',
    staleTime: 0,
    name: ['space-group-usage', api.spaceId, source],
    read: (signal) =>
      source ? readUsage(api, source.id, signal) : Promise.resolve([]),
    select: (sources) => sources,
  })
}
