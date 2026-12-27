import type { CancellationSignal as Signal } from '@aster/platform'

type Named = { readonly id: string; readonly name: string }
export type Project = Named & { readonly spaceId: string }
export type Space = Named & { readonly role: 'admin' | 'member' }
export type SourceType = Named & {
  readonly isTask: boolean
  readonly fields: readonly SourceField[]
  readonly publicFilterFieldIds?: readonly string[]
}
export type SourceField = Named & {
  readonly kind: string
  readonly formula?: { readonly resultKind: string }
  readonly options?: readonly {
    readonly id: string
    readonly label: string
    readonly disabled?: boolean
    readonly parentId?: string
  }[]
}

type Scalar =
  | string
  | number
  | boolean
  | readonly string[]
  | { readonly startDate: string; readonly endDate: string }
type FieldValue = Scalar | readonly Readonly<Record<string, Scalar>>[]
type Operator =
  'eq' | 'ne' | 'lt' | 'lte' | 'gt' | 'gte' | 'contains' | 'is_empty' | 'is_set'
export type SourceFilter = {
  readonly all?: readonly SourceFilter[]
  readonly any?: readonly SourceFilter[]
  readonly fieldId?: string
  readonly operator?:
    Operator | 'any_of' | 'none_of' | 'all_of' | 'not_contains' | 'within'
  readonly value?: FieldValue
  readonly part?: 'start' | 'end'
  readonly includeCurrentMember?: true
  readonly relativeDate?: {
    readonly unit: 'day' | 'week' | 'month'
    readonly from: number
    readonly to: number
  }
  readonly property?:
    | 'title'
    | 'number'
    | 'type'
    | 'status'
    | 'assignee'
    | 'created_at'
    | 'updated_at'
    | 'start_date'
    | 'due_date'
    | 'estimate_minutes'
    | 'state'
    | 'sprint'
}
type Pair = { readonly projectId: string; readonly typeId: string }
export type Source = Pair & {
  readonly unavailable?: boolean
  readonly filter?: SourceFilter
}
export type Mapping = Pair & { readonly fieldId: string }
export type OperationsKind =
  'text' | 'number' | 'percentage' | 'date' | 'boolean' | 'select'
export type Column = Named & {
  readonly mappings?: readonly Mapping[]
  readonly operationsKind?: OperationsKind
  readonly unavailable?: boolean
}
export type PanoramaFilter =
  | { readonly all: readonly PanoramaFilter[] }
  | { readonly any: readonly PanoramaFilter[] }
  | {
      readonly fieldId: string
      readonly operator: Operator
      readonly value?: string | number | boolean
    }
type Operations = {
  readonly filter?: PanoramaFilter
  readonly sortColumnId?: string
  readonly sortDirection?: 'asc' | 'desc'
  readonly groupColumnId?: string
}
type Home = {
  readonly spaceId: string
  readonly visibility: 'private' | 'shared'
  readonly scope?: 'condition' | 'fixed'
}
export type PanoramaView = Named &
  Home & {
    readonly sources?: readonly Source[]
    readonly columns?: readonly Column[]
    readonly revision: string
    readonly canEdit: boolean
    readonly canDelete: boolean
    readonly canManageAccess: boolean
    readonly defaultOperations?: Operations
    readonly accessMode?: Access['mode']
  }
type SourceInput = Omit<Source, 'unavailable'>
export type NewView = Home & {
  readonly name: string
  readonly sources: readonly SourceInput[]
  readonly columns?: readonly (Named & {
    readonly mappings: readonly Mapping[]
  })[]
}
export type EditView = {
  readonly revision: string
  readonly name?: string
  readonly sources?: readonly SourceInput[]
  readonly columns?: readonly {
    readonly id?: string
    readonly name?: string
    readonly mappings?: readonly Mapping[]
  }[]
}
export type PanoramaQuery = Operations & {
  readonly limit?: number
  readonly cursor?: string
  readonly search?: string
  readonly skipViewDefaults?: boolean
}
export type Place = { readonly projectId: string; readonly recordId: string }
type Status = {
  readonly statusName?: string
  readonly statusColor?: string
  readonly statusCategory?: 'todo' | 'in_progress' | 'done'
}
export type PanoramaItem = Status & {
  readonly project: Project
  readonly spaceName: string
  readonly typeName: string
  readonly displayValues?: Readonly<Record<string, string>>
  readonly groupValue?: string
  readonly record: Status & {
    readonly id: string
    readonly title: string
    readonly displayCode?: string
    readonly typeId: string
    readonly values: Readonly<Record<string, unknown>>
  }
}
export type PanoramaPage = {
  readonly viewRevision: string
  readonly nextCursor?: string
  readonly items: readonly PanoramaItem[]
}
export type Role = 'viewer' | 'collaborator'
export type Access = {
  readonly mode: 'space' | 'restricted'
  readonly revision: string
  readonly grants: readonly { readonly memberId: string; readonly role: Role }[]
  readonly groupGrants: readonly {
    readonly groupId: string
    readonly role: Role
  }[]
}
export type Roster = {
  readonly members: readonly (Named & {
    readonly disabled: boolean
    readonly kind: string
  })[]
  readonly groups: readonly (Named & {
    readonly active: boolean
    readonly spaceId?: string
  })[]
}
export type Refusal =
  | 'stale'
  | 'gone'
  | 'forbidden'
  | 'invalid'
  | 'failed'
  | 'source'
  | 'mapping'
  | 'authority'
  | 'defaults'
  | 'cursor'
  | 'limit'
  | 'access'
  | 'membership'
  | 'filter'
type Answer<T> = Promise<T | Refusal>

export type PanoramaApi = {
  readonly schema: (
    projectId: string,
    signal: Signal,
  ) => Promise<{ readonly types: readonly SourceType[] }>
  readonly list: (signal: Signal) => Promise<readonly PanoramaView[]>
  readonly get: (id: string, signal: Signal) => Answer<PanoramaView>
  readonly query: (
    id: string,
    query: PanoramaQuery,
    signal: Signal,
  ) => Answer<PanoramaPage>
  readonly newId: () => string
  readonly create: (input: NewView) => Answer<PanoramaView>
  readonly edit: (id: string, input: EditView) => Answer<PanoramaView>
  readonly remove: (
    id: string,
    revision: string,
    places: readonly Place[],
  ) => Answer<PanoramaView>
  readonly delete: (id: string, revision: string) => Answer<undefined>
  readonly access: (id: string, signal: Signal) => Answer<Access>
  readonly roster: (spaceId: string, signal: Signal) => Promise<Roster>
  readonly grant: (id: string, access: Access) => Answer<Access>
}
