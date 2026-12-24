import { useAnswer, type CancellationSignal } from '@aster/platform'

export type SpaceIconKey =
  '' | 'building' | 'code' | 'film' | 'layers' | 'rocket' | 'shapes'
export type Space = {
  readonly id: string
  readonly name: string
  readonly iconKey?: SpaceIconKey
}
export type Project = {
  readonly id: string
  readonly name: string
  readonly spaceId: string
}
export type ModuleIconKey =
  'layers' | 'list' | 'board' | 'box' | 'bookmark' | 'clipboard'
export type Module = {
  readonly id: string
  // The type of the items in it.
  readonly typeId: string
  readonly name: string
  readonly icon?: ModuleIconKey
  readonly hidden?: boolean
}
// A type of work item, as the project defines it.
type ItemType = {
  readonly id: string
  readonly name: string
  readonly isTask: boolean
  readonly overallSchedule?: {
    readonly dateRangeFieldId: string
    readonly estimateFieldId: string
  }
}
export type Workspace = {
  readonly project: Project
  // What this person may do in it.
  readonly role: 'admin' | 'editor' | 'viewer'
  readonly types: readonly ItemType[]
  readonly modules: readonly Module[]
}
export type SpacesApi = {
  readonly listSpaces: (signal: CancellationSignal) => Promise<readonly Space[]>
  readonly listProjects: (
    signal: CancellationSignal,
  ) => Promise<readonly Project[]>
  // `null`: the project does not exist, or this person cannot see it.
  readonly readWorkspace: (
    projectId: string,
    signal: CancellationSignal,
  ) => Promise<Workspace | null>
}

// Names change seldom. Going from page to page does not ask for them again.
const kept = { kind: 'metadata', staleTime: 60_000 } as const
const all = <Value>(value: Value) => value

export function useSpaces(api: SpacesApi) {
  return useAnswer({
    kind: kept.kind,
    staleTime: kept.staleTime,
    name: ['spaces'],
    read: api.listSpaces,
    select: all,
  })
}

// Those of every space.
export function useAllProjects(api: SpacesApi) {
  return useAnswer({
    kind: kept.kind,
    staleTime: kept.staleTime,
    name: ['projects'],
    read: api.listProjects,
    select: all<readonly Project[]>,
  })
}

export function useProjects(api: SpacesApi, spaceId: string) {
  return useAnswer({
    kind: kept.kind,
    staleTime: kept.staleTime,
    name: ['projects'],
    read: api.listProjects,
    select: (projects) =>
      projects.filter((project) => project.spaceId === spaceId),
  })
}

export function useWorkspace(api: SpacesApi, projectId: string) {
  return useAnswer({
    kind: kept.kind,
    staleTime: kept.staleTime,
    name: ['workspace', projectId],
    read: (signal) => api.readWorkspace(projectId, signal),
    select: all,
  })
}
