import type { CancellationSignal } from '@aster/platform'

export type RecycleRefusal =
  'forbidden' | 'gone' | 'stale' | 'nameMismatch' | 'linked' | 'failed'

export type RecycledSpace = {
  readonly id: string
  readonly name: string
  readonly revision: number
  readonly deletedAt?: string | undefined
}

export type RecycledProject = {
  readonly id: string
  readonly spaceId: string
  readonly name: string
  readonly revision: number
  readonly deletedAt?: string | undefined
}

export type RecycleBinPage<Item> = {
  readonly items: readonly Item[]
  readonly nextCursor?: string
}

export type RecycleBinApi = {
  readonly recycleSpace: (
    spaceId: string,
    confirmName: string,
  ) => Promise<RecycledSpace | RecycleRefusal>
  readonly listSpaces: (
    cursor: string | undefined,
    signal: CancellationSignal,
  ) => Promise<RecycleBinPage<RecycledSpace>>
  readonly restoreSpace: (
    spaceId: string,
    revision: number,
  ) => Promise<RecycledSpace | RecycleRefusal>
  readonly recycleProject: (
    projectId: string,
  ) => Promise<RecycledProject | RecycleRefusal>
  readonly listProjects: (
    cursor: string | undefined,
    signal: CancellationSignal,
  ) => Promise<RecycleBinPage<RecycledProject>>
  readonly restoreProject: (
    projectId: string,
    revision: number,
  ) => Promise<RecycledProject | RecycleRefusal>
}

export function recycledSpacesReading(api: RecycleBinApi) {
  return {
    kind: 'detail' as const,
    staleTime: 0,
    name: ['recycle-bin', 'spaces'] as const,
    read: api.listSpaces,
  }
}

export function recycledProjectsReading(api: RecycleBinApi) {
  return {
    kind: 'detail' as const,
    staleTime: 0,
    name: ['recycle-bin', 'projects'] as const,
    read: api.listProjects,
  }
}
