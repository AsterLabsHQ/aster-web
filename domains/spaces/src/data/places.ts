import { useAnswer, useRefresh, type CancellationSignal } from '@aster/platform'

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
// A type of work item. The pages of a space only name it. The application knows more.
export type ItemType = { readonly id: string; readonly name: string }
export type Workspace<Type extends ItemType = ItemType> = {
  readonly project: Project
  // Goes up when somebody changes the types.
  readonly configRevision?: number
  // What this person may do in it.
  readonly role: 'admin' | 'editor' | 'viewer'
  readonly types: readonly Type[]
  readonly modules: readonly Module[]
}
export type SpacesApi<Type extends ItemType = ItemType> = {
  readonly listSpaces: (signal: CancellationSignal) => Promise<readonly Space[]>
  readonly listProjects: (
    signal: CancellationSignal,
  ) => Promise<readonly Project[]>
  // `null`: the project does not exist, or this person cannot see it.
  readonly readWorkspace: (
    projectId: string,
    signal: CancellationSignal,
  ) => Promise<Workspace<Type> | null>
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

export function useWorkspace<Type extends ItemType>(
  api: SpacesApi<Type>,
  projectId: string,
) {
  return useAnswer({
    kind: kept.kind,
    staleTime: kept.staleTime,
    name: ['workspace', projectId],
    read: (signal) => api.readWorkspace(projectId, signal),
    select: all,
  })
}

// Reads a project again. What is on the screen stays there meanwhile.
export function useWorkspaceRefresh(projectId: string) {
  const refresh = useRefresh()
  return () => refresh({ kind: kept.kind, name: ['workspace', projectId] })
}
