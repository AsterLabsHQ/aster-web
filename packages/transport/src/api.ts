import { z } from 'zod'
import type { components, operations } from './contract'
import {
  createTransport,
  HttpError,
  type Cancellation,
  type Operation,
} from './index'

type Schemas = components['schemas']
type Body<Id extends keyof operations> = operations[Id] extends {
  requestBody: { content: { 'application/json': infer Json } }
}
  ? Json
  : never

const id = z.string().regex(/^[a-zA-Z0-9_.-]{1,128}$/)
const memberSession: z.ZodType<Schemas['MemberSession']> = z.object({
  tenantId: id,
  memberId: id,
  name: z.string(),
  tenantAdmin: z.boolean(),
  expiresAt: z.string(),
  // It goes into a header.
  csrfToken: z.string().regex(/^[\x21-\x7e]+$/),
})
const invitation: z.ZodType<Schemas['PasswordSetupInvitation']> = z.object({
  tenantName: z.string().min(1),
  memberName: z.string().min(1),
  login: z.string().min(1),
  expiresAt: z.string(),
})

// The answers below hold more than the app reads.
const space: z.ZodType<Pick<Schemas['Space'], 'id' | 'name' | 'iconKey'>> =
  z.object({
    id,
    name: z.string(),
    iconKey: z
      .enum(['', 'building', 'code', 'film', 'layers', 'rocket', 'shapes'])
      .exactOptional(),
  })
const project: z.ZodType<Pick<Schemas['Project'], 'id' | 'name' | 'spaceId'>> =
  z.object({ id, name: z.string(), spaceId: id })
const spaces = z.object({ items: z.array(space) })
const projects = z.object({ items: z.array(project) })
// The server leaves out a default value, which the generated type does not say.
type Module = Pick<
  Schemas['ProjectModule'],
  'id' | 'typeId' | 'name' | 'icon'
> &
  Partial<Pick<Schemas['ProjectModule'], 'hidden'>>
const module: z.ZodType<Module> = z.object({
  id,
  typeId: id,
  name: z.string().min(1),
  icon: z
    .enum(['layers', 'list', 'board', 'box', 'bookmark', 'clipboard'])
    .exactOptional(),
  hidden: z.boolean().exactOptional(),
})
const workspace = z.object({ project, modules: z.array(module) })

const secret = z.string().min(1)
const credentials: z.ZodType<Body<'createPasswordSession'>> = z.strictObject({
  login: z.string().min(1).max(254),
  password: secret,
})
const setupToken: z.ZodType<Body<'inspectPasswordSetup'>> = z.strictObject({
  token: secret,
})
const newPassword: z.ZodType<Body<'completePasswordSetup'>> = z.strictObject({
  token: secret,
  password: secret,
})

const common = {
  browser: true,
  csrf: false,
  timeoutMs: 15_000,
  idempotency: false,
  preconditions: [],
  conflicts: {},
} as const
const nothing = (body: unknown) => body === undefined
const accepts = (schema: z.ZodType) => (body: unknown) =>
  schema.safeParse(body).success
// Each call below reads the value with the schema of its answer.
const json = {
  response: 'json',
  statuses: [200],
  decode: (value: unknown) => value,
} as const
const empty = {
  response: 'empty',
  statuses: [204],
  decode: () => undefined,
} as const

const read = (path: string): Operation => ({
  ...common,
  ...json,
  method: 'GET',
  path,
  validateBody: nothing,
})

const session = '/open/v1/auth/session'
const registry = new Map<keyof operations, Operation>([
  ['getMemberSession', read(session)],
  [
    'createPasswordSession',
    {
      ...common,
      ...empty,
      method: 'POST',
      path: session,
      validateBody: accepts(credentials),
    },
  ],
  [
    'logoutMemberSession',
    {
      ...common,
      ...empty,
      method: 'DELETE',
      path: session,
      csrf: true,
      validateBody: nothing,
    },
  ],
  [
    'inspectPasswordSetup',
    {
      ...common,
      ...json,
      method: 'POST',
      path: '/open/v1/auth/password-setup:inspect',
      validateBody: accepts(setupToken),
    },
  ],
  [
    'completePasswordSetup',
    {
      ...common,
      ...empty,
      method: 'POST',
      path: '/open/v1/auth/password-setup:complete',
      validateBody: accepts(newPassword),
    },
  ],
  ['listSpaces', read('/open/v1/spaces')],
  ['listProjects', read('/open/v1/projects')],
  ['getProjectWorkspace', read('/open/v1/projects/{projectId}/workspace')],
])

// The calls of the public API. The CSRF token of the session stays in here.
export function createApi() {
  let csrf: string | undefined
  const request = createTransport(registry, () => csrf)
  return {
    // `null`: nobody is signed in.
    readSession: async (signal: Cancellation) => {
      try {
        const { value } = await request('getMemberSession', { signal })
        const { tenantId, memberId, name, csrfToken } =
          memberSession.parse(value)
        // A newer reading owns the token once this one is cancelled.
        if (!signal.aborted) csrf = csrfToken
        return { tenantId, memberId, name }
      } catch (error) {
        if (!signal.aborted) csrf = undefined
        if (error instanceof HttpError && error.status === 401) return null
        throw error
      }
    },
    signIn: async (body: Body<'createPasswordSession'>) => {
      await request('createPasswordSession', { body })
    },
    signOut: async () => {
      await request('logoutMemberSession')
      csrf = undefined
    },
    inspectInvitation: async (
      body: Body<'inspectPasswordSetup'>,
      signal: Cancellation,
    ) => {
      const { value } = await request('inspectPasswordSetup', { body, signal })
      return invitation.parse(value)
    },
    setPassword: async (body: Body<'completePasswordSetup'>) => {
      await request('completePasswordSetup', { body })
    },
    listSpaces: async (signal: Cancellation) => {
      const { value } = await request('listSpaces', { signal })
      return spaces.parse(value).items
    },
    listProjects: async (signal: Cancellation) => {
      const { value } = await request('listProjects', { signal })
      return projects.parse(value).items
    },
    readWorkspace: async (projectId: string, signal: Cancellation) => {
      const { value } = await request('getProjectWorkspace', {
        params: { projectId },
        signal,
      })
      return workspace.parse(value)
    },
  }
}
