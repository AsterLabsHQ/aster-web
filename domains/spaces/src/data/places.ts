import {
  useAnswer,
  useRefreshOf,
  type CancellationSignal,
  type Reading,
} from '@aster/platform'

export type SpaceIconKey =
  '' | 'building' | 'code' | 'film' | 'layers' | 'rocket' | 'shapes'
export type Space = {
  readonly id: string
  readonly name: string
  readonly role: 'admin' | 'member'
  readonly iconKey?: string
}
export type Project = {
  readonly id: string
  readonly name: string
  readonly spaceId: string
}
export type ProjectTemplate = {
  readonly id: string
  readonly name: string
  readonly description?: string
  readonly spaceId?: string
  readonly revision?: number
  readonly sampleDataAvailable?: boolean
}
export type NewProject = {
  readonly name: string
  readonly spaceId: string
  readonly templateId?: string
  readonly templateRevision?: number
  readonly includeSampleData?: boolean
}
export type PlaceRefusal = 'forbidden' | 'invalid' | 'gone' | 'failed'
type ModuleIconKey =
  'layers' | 'list' | 'board' | 'box' | 'bookmark' | 'clipboard'
export type Module = {
  readonly id: string
  // The type of the items in it.
  readonly typeId: string
  readonly name: string
  readonly icon?: ModuleIconKey
  readonly hidden?: boolean
  readonly defaultViewId?: string
}
// A type of work item. The pages of a space only name it. The application knows more.
export type ItemType = { readonly id: string; readonly name: string }
// How items of one type belong to those of another, or of the same.
type Relation = {
  readonly id: string
  // As the source sees the target, and the other way round.
  readonly name: string
  readonly reverseName: string
  readonly sourceTypeId: string
  readonly targetTypeId: string
}
export type Workspace<Type extends ItemType = ItemType> = {
  readonly project: Project
  // Goes up when somebody changes the types.
  readonly configRevision?: number
  // What this person may do in it.
  readonly role: 'admin' | 'editor' | 'viewer'
  readonly types: readonly Type[]
  readonly modules: readonly Module[]
  readonly relations: readonly Relation[]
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
  readonly createSpace: (
    key: string,
    name: string,
  ) => Promise<Space | PlaceRefusal>
  readonly listTemplates: (
    signal: CancellationSignal,
  ) => Promise<readonly ProjectTemplate[]>
  readonly createProject: (
    key: string,
    project: NewProject,
  ) => Promise<Project | PlaceRefusal>
  readonly newKey: () => string
}

// Names change seldom. Going from page to page does not ask for them again.
const kept = { kind: 'metadata', staleTime: 60_000 } as const
const all = <Value>(value: Value) => value

export function spacesReading(api: SpacesApi): Reading<readonly Space[]> {
  return {
    kind: kept.kind,
    staleTime: kept.staleTime,
    name: ['spaces'],
    read: api.listSpaces,
  }
}

export function projectsReading(api: SpacesApi): Reading<readonly Project[]> {
  return {
    kind: kept.kind,
    staleTime: kept.staleTime,
    name: ['projects'],
    read: api.listProjects,
  }
}

export function templatesReading(
  api: SpacesApi,
): Reading<readonly ProjectTemplate[]> {
  return {
    kind: 'detail',
    staleTime: 0,
    name: ['templates'],
    read: api.listTemplates,
  }
}

export function useSpaces(api: SpacesApi) {
  return useAnswer({ ...spacesReading(api), select: all })
}

// Those of every space.
export function useAllProjects(api: SpacesApi) {
  return useAnswer({
    ...projectsReading(api),
    select: all<readonly Project[]>,
  })
}

export function useProjects(api: SpacesApi, spaceId: string) {
  return useAnswer({
    ...projectsReading(api),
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
  const refreshOf = useRefreshOf()
  return () => refreshOf({ kind: kept.kind, name: ['workspace', projectId] })
}
