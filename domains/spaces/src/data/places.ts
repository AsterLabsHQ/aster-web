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
  readonly name: string
  readonly icon?: ModuleIconKey
  readonly hidden?: boolean
}
export type Workspace = {
  readonly project: Project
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
