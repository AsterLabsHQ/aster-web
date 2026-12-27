import * as z from 'zod/mini'
import { distinct, uniqueIds } from './fields'
import { createTransport, type Cancellation, type Token } from './index'
import {
  common,
  id,
  json,
  moment,
  nothing,
  positiveRevision,
  read,
  remove,
  send,
  type Body,
  type Registry,
  type Schemas,
} from './operations'
import { groupName } from './project-groups'

const visibility = z.enum(['private', 'shared'])
const scopes: z.ZodMiniType<Schemas['ApplicationScopes']> = z
  .array(
    z.enum([
      'projects:read',
      'work_items:read',
      'work_items:write',
      'events:read',
      'events:manage',
    ]),
  )
  .check(z.minLength(1), z.maxLength(5), z.refine(distinct))
const application: z.ZodMiniType<Schemas['Application']> = z.object({
  id,
  name: z.string(),
  ownerTenantId: id,
  visibility,
  scopes,
  createdAt: moment,
})
const installation: z.ZodMiniType<Schemas['ApplicationInstallation']> =
  z.object({
    id,
    applicationId: id,
    name: z.string(),
    tenantId: id,
    authorizedScopes: scopes,
    credentialRevision: positiveRevision,
    createdAt: moment,
    revokedAt: z.exactOptional(moment),
  })
const applications = z.object({
  items: z.array(application).check(z.refine(uniqueIds)),
})
const installations = z.object({
  items: z.array(installation).check(z.refine(uniqueIds)),
})
const credential: z.ZodMiniType<Schemas['ApplicationInstallationCredential']> =
  z.object({
    installation,
    clientId: id,
    clientSecret: z.string().check(z.minLength(1)),
  })

// Never propagate diagnostics containing a one-time credential.
function issued(value: unknown) {
  const result = credential.safeParse(value)
  if (!result.success || result.data.installation.revokedAt !== undefined)
    throw new Error('APPLICATION_CREDENTIAL')
  return result.data
}

type Scopes = { scopes: Readonly<Schemas['ApplicationScopes']> }
type Register = Pick<Body<'createApplication'>, 'name'> &
  Partial<Pick<Body<'createApplication'>, 'visibility'>> &
  Scopes
type Install = Pick<Body<'installApplication'>, 'applicationId'> & Scopes
const register: z.ZodMiniType<Register> = z.strictObject({
  name: groupName,
  visibility: z.exactOptional(visibility),
  scopes,
})
const install: z.ZodMiniType<Install> = z.strictObject({
  applicationId: id,
  scopes,
})

type Project = { installationId: string; projectId: string }
type Access = Body<'setApplicationProjectGrant'>
const access = {
  role: z.enum(['viewer', 'editor']),
  automationAssign: z.exactOptional(z.boolean()),
}
function validAccess({ role, automationAssign }: Access) {
  return role === 'editor' || automationAssign !== true
}
const change: z.ZodMiniType<Access> = z
  .strictObject(access)
  .check(z.refine(validAccess))
const grant: z.ZodMiniType<Schemas['ApplicationProjectGrant']> = z
  .object({ installationId: id, projectId: id, ...access })
  .check(z.refine(validAccess))
const grants = z.object({
  items: z
    .array(grant)
    .check(z.refine((rows) => distinct(rows.map((row) => row.projectId)))),
})

const definitions = '/open/v1/applications'
const installed = '/open/v1/application-installations'
const one = installed + '/{installationId}'
const projects = one + '/projects'
const project = projects + '/{projectId}'
const registry: Registry = [
  ['listApplications', read(definitions)],
  [
    'createApplication',
    { ...send('POST', definitions, register), statuses: [201] },
  ],
  ['listApplicationInstallations', read(installed)],
  [
    'installApplication',
    { ...send('POST', installed, install), statuses: [201] },
  ],
  [
    'rotateApplicationSecret',
    {
      ...common,
      ...json,
      method: 'POST',
      path: one + ':rotate-secret',
      csrf: true,
      validateBody: nothing,
    },
  ],
  ['uninstallApplication', remove(one)],
  ['listApplicationProjectGrants', read(projects)],
  ['setApplicationProjectGrant', send('PUT', project, change)],
  ['removeApplicationProjectGrant', remove(project)],
]

export function connectApplications(token: Token) {
  const request = createTransport(registry, token)
  return {
    listApplications: async (signal: Cancellation) => {
      const { value } = await request('listApplications', { signal })
      return applications.parse(value).items
    },
    createApplication: async (body: Register) => {
      const { value } = await request('createApplication', { body })
      return application.parse(value)
    },
    listApplicationInstallations: async (signal: Cancellation) => {
      const { value } = await request('listApplicationInstallations', {
        signal,
      })
      return installations.parse(value).items
    },
    installApplication: async (body: Install) => {
      const { value } = await request('installApplication', { body })
      const result = issued(value)
      if (result.installation.applicationId !== body.applicationId)
        throw new Error('APPLICATION_CREDENTIAL')
      return result
    },
    rotateApplicationSecret: async (installationId: string) => {
      const { value } = await request('rotateApplicationSecret', {
        params: { installationId },
      })
      const result = issued(value)
      if (result.installation.id !== installationId)
        throw new Error('APPLICATION_CREDENTIAL')
      return result
    },
    uninstallApplication: async (installationId: string) => {
      await request('uninstallApplication', { params: { installationId } })
    },
    listApplicationProjectGrants: async (
      installationId: string,
      signal: Cancellation,
    ) => {
      const { value } = await request('listApplicationProjectGrants', {
        params: { installationId },
        signal,
      })
      const { items } = grants.parse(value)
      if (items.some((item) => item.installationId !== installationId))
        throw new Error('APPLICATION_GRANT')
      return items
    },
    setApplicationProjectGrant: async (params: Project, body: Access) => {
      const { value } = await request('setApplicationProjectGrant', {
        params,
        body,
      })
      const item = grant.parse(value)
      if (
        item.installationId !== params.installationId ||
        item.projectId !== params.projectId
      )
        throw new Error('APPLICATION_GRANT')
      return item
    },
    removeApplicationProjectGrant: async (params: Project) => {
      await request('removeApplicationProjectGrant', { params })
    },
  }
}
