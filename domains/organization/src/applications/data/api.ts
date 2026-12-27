import type { CancellationSignal } from '@aster/platform'

export type Scope =
  | 'projects:read'
  | 'work_items:read'
  | 'work_items:write'
  | 'events:read'
  | 'events:manage'

export type Application = {
  readonly id: string
  readonly name: string
  readonly scopes: readonly Scope[]
}

export type Installation = {
  readonly id: string
  readonly applicationId: string
  readonly name: string
  readonly authorizedScopes: readonly Scope[]
  readonly revokedAt?: string
}

export type Credential = {
  readonly installation: Installation
  readonly clientId: string
  readonly clientSecret: string
}

export type Project = {
  readonly id: string
  readonly name: string
  readonly spaceName?: string
}

export type Grant = {
  readonly projectId: string
  readonly role: 'editor' | 'viewer'
  readonly automationAssign?: boolean
}

export type GrantInput =
  | { readonly role: 'editor'; readonly automationAssign: boolean }
  | { readonly role: 'viewer' }

export type ApplicationRefusal =
  | 'name'
  | 'identifier'
  | 'scopes'
  | 'missing'
  | 'installed'
  | 'gone'
  | 'projectAdmin'
  | 'projectGone'
  | 'role'
  | 'forbidden'
  | 'failed'

type Result<T> = Promise<T | ApplicationRefusal>

// A null list means that the organization administrator role is gone.
export type ApplicationsApi = {
  readonly definitions: (
    signal: CancellationSignal,
  ) => Promise<readonly Application[] | null>
  readonly installations: (
    signal: CancellationSignal,
  ) => Promise<readonly Installation[] | null>
  readonly projects: (signal: CancellationSignal) => Promise<readonly Project[]>
  readonly grants: (
    installationId: string,
    signal: CancellationSignal,
  ) => Promise<readonly Grant[] | null>
  readonly create: (input: {
    name: string
    scopes: Scope[]
  }) => Result<Application>
  readonly install: (input: {
    applicationId: string
    scopes: Scope[]
  }) => Result<Credential>
  readonly rotate: (installationId: string) => Result<Credential>
  readonly uninstall: (installationId: string) => Result<undefined>
  readonly setGrant: (
    installationId: string,
    projectId: string,
    input: GrantInput,
  ) => Result<Grant>
  readonly removeGrant: (
    installationId: string,
    projectId: string,
  ) => Result<undefined>
  readonly copy: (text: string) => Promise<boolean>
}
