import * as z from 'zod/mini'
import { createTransport, type Cancellation, type Token } from './index'
import {
  id,
  placeName,
  project,
  read,
  send,
  spaceRole,
  type Body,
  type Registry,
  type Schemas,
} from './operations'

// The answers below hold more than the app reads.
const space: z.ZodMiniType<
  Pick<Schemas['Space'], 'id' | 'name' | 'role'> & { iconKey?: string }
> = z.object({
  id,
  name: z.string(),
  role: spaceRole,
  iconKey: z.exactOptional(z.string()),
})
type Template = Pick<
  Schemas['ProjectTemplate'],
  'id' | 'name' | 'description' | 'spaceId' | 'revision'
> &
  Partial<Pick<Schemas['ProjectTemplate'], 'sampleDataAvailable'>>
const projectTemplate: z.ZodMiniType<Template> = z.object({
  id,
  name: z.string(),
  description: z.exactOptional(z.string()),
  spaceId: z.exactOptional(id),
  revision: z.exactOptional(z.int().check(z.positive())),
  sampleDataAvailable: z.exactOptional(z.boolean()),
})
const spaces = z.object({ items: z.array(space) })
const projects = z.object({ items: z.array(project) })
const projectTemplates = z.object({ items: z.array(projectTemplate) })
const newSpace: z.ZodMiniType<Body<'createSpace'>> = z.strictObject({
  name: placeName,
})
type NewProject = Pick<
  Body<'createProject'>,
  'name' | 'spaceId' | 'templateId' | 'templateRevision'
> &
  Partial<Pick<Body<'createProject'>, 'includeSampleData'>>
const newProject: z.ZodMiniType<NewProject> = z.strictObject({
  name: placeName,
  spaceId: id,
  templateId: z.exactOptional(id),
  templateRevision: z.exactOptional(z.int().check(z.nonnegative())),
  includeSampleData: z.exactOptional(z.boolean()),
})

const registry: Registry = [
  ['listSpaces', read('/open/v1/spaces')],
  [
    'createSpace',
    {
      ...send('POST', '/open/v1/spaces', newSpace),
      statuses: [201],
      idempotency: true,
    },
  ],
  ['listProjects', read('/open/v1/projects')],
  [
    'createProject',
    {
      ...send('POST', '/open/v1/projects', newProject),
      statuses: [201],
      idempotency: true,
    },
  ],
  ['listProjectTemplates', read('/open/v1/templates')],
  ['getProjectWorkspace', read('/open/v1/projects/{projectId}/workspace')],
]

export function connectPlaces(token: Token) {
  const request = createTransport(registry, token)
  return {
    listSpaces: async (signal: Cancellation) => {
      const { value } = await request('listSpaces', { signal })
      return spaces.parse(value).items
    },
    createSpace: async (idempotencyKey: string, body: Body<'createSpace'>) => {
      const { value } = await request('createSpace', { idempotencyKey, body })
      return space.parse(value)
    },
    listProjects: async (signal: Cancellation) => {
      const { value } = await request('listProjects', { signal })
      return projects.parse(value).items
    },
    listProjectTemplates: async (signal: Cancellation) => {
      const { value } = await request('listProjectTemplates', { signal })
      return projectTemplates.parse(value).items
    },
    createProject: async (
      idempotencyKey: string,
      body: z.input<typeof newProject>,
    ) => {
      const { value } = await request('createProject', {
        idempotencyKey,
        body,
      })
      return project.parse(value)
    },
    readWorkspace: async (projectId: string, signal: Cancellation) => {
      const [{ value }, { workspaceOf }] = await Promise.all([
        request('getProjectWorkspace', { params: { projectId }, signal }),
        import('./workspace'),
      ])
      return workspaceOf(value)
    },
  }
}
