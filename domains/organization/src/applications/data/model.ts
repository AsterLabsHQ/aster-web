import type {
  Application,
  ApplicationRefusal,
  ApplicationsApi,
  Grant,
  GrantInput,
  Installation,
  Scope,
} from './api'

export type Listing = {
  readonly active: readonly Installation[]
  readonly revoked: readonly Installation[]
  readonly waiting: readonly Application[]
}

// An application with a revoked installation belongs only in the read-only history.
export function listing(
  definitions: readonly Application[],
  installations: readonly Installation[],
): Listing {
  const used = new Set(installations.map(({ applicationId }) => applicationId))
  return {
    active: installations.filter(({ revokedAt }) => revokedAt === undefined),
    revoked: installations.filter(({ revokedAt }) => revokedAt !== undefined),
    waiting: definitions.filter(({ id }) => !used.has(id)),
  }
}

export function installed(list: Listing, installation: Installation): Listing {
  return {
    ...list,
    active: [
      ...list.active.filter(({ id }) => id !== installation.id),
      installation,
    ],
    waiting: list.waiting.filter(({ id }) => id !== installation.applicationId),
  }
}

export function revoked(list: Listing, id: string): Listing {
  return {
    ...list,
    active: list.active.filter((app) => app.id !== id),
    revoked: [...list.revoked, ...list.active.filter((app) => app.id === id)],
  }
}

export type Draft = {
  readonly source: 'new' | 'shared'
  readonly name: string
  readonly identifier: string
  readonly scopes: readonly Scope[]
}

type Plan =
  | {
      readonly kind: 'register'
      readonly name: string
      readonly scopes: Scope[]
    }
  | {
      readonly kind: 'install'
      readonly applicationId: string
      readonly scopes: Scope[]
    }

export function planFor(
  draft: Draft,
  registered?: Application,
): Plan | ApplicationRefusal {
  const scopes = [...draft.scopes]
  if (!scopes.length) return 'scopes'
  if (registered)
    return { kind: 'install', applicationId: registered.id, scopes }
  if (draft.source === 'shared') {
    const applicationId = draft.identifier.trim()
    if (!/^[a-zA-Z0-9_.-]{1,128}$/.test(applicationId)) return 'identifier'
    return { kind: 'install', applicationId, scopes }
  }
  const name = draft.name.trim()
  if (!name || Array.from(name).length > 120) return 'name'
  return { kind: 'register', name, scopes }
}

// The second request can fail independently. Keep the receipt before sending it.
export async function installFrom(
  api: Pick<ApplicationsApi, 'create' | 'install'>,
  plan: Plan,
  registered: (app: Application) => void,
  present: () => boolean,
) {
  const { scopes } = plan
  if (plan.kind === 'install')
    return api.install({ applicationId: plan.applicationId, scopes })
  const result = await api.create({ name: plan.name, scopes })
  if (typeof result === 'string') return result
  if (!present()) return 'failed' as const
  registered(result)
  return api.install({ applicationId: result.id, scopes })
}

export function grantInput(role: Grant['role'], assign: boolean): GrantInput {
  return role === 'editor' ? { role, automationAssign: assign } : { role }
}

export function sameAccess(
  before: Grant | undefined,
  current: Grant | undefined,
) {
  return (
    before?.role === current?.role &&
    (before?.automationAssign === true) === (current?.automationAssign === true)
  )
}

export function granted(
  grants: readonly Grant[],
  projectId: string,
  grant?: Grant,
) {
  const others = grants.filter((item) => item.projectId !== projectId)
  return grant ? [...others, grant] : others
}
