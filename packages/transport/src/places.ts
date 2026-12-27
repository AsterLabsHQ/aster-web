import * as z from 'zod/mini'
import { field, workflow, type FormField, type Workflow } from './fields'
import { createTransport, type Cancellation, type Token } from './index'
import {
  displayKind,
  id,
  moduleIcons,
  placeName,
  positiveRevision,
  projectRole,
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
const project: z.ZodMiniType<
  Pick<Schemas['Project'], 'id' | 'name' | 'spaceId'>
> = z.object({ id, name: z.string(), spaceId: id })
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
// The server leaves out a default value, which the generated type does not say.
type Module = Pick<
  Schemas['ProjectModule'],
  'id' | 'typeId' | 'name' | 'defaultViewId'
> &
  Partial<Pick<Schemas['ProjectModule'], 'hidden'>> & { icon?: string }
const module: z.ZodMiniType<Module> = z.object({
  id,
  typeId: id,
  name: z.string().check(z.minLength(1)),
  icon: z.exactOptional(displayKind),
  hidden: z.exactOptional(z.boolean()),
  defaultViewId: z.exactOptional(id),
})
const workTimeTracking = z.enum(['disabled', 'work_item', 'node', 'all'])
const recordType: z.ZodMiniType<
  Pick<
    Schemas['RecordType'],
    | 'id'
    | 'name'
    | 'isTask'
    | 'disabled'
    | 'overallSchedule'
    | 'workTimeTracking'
  > & {
    actionPolicy?: { teamWorkTime?: Record<string, unknown> }
    sprint?: Schemas['SprintSettings']
    fields: FormField[]
    workflow?: Workflow
  }
> = z.object({
  id,
  name: z.string().check(z.minLength(1)),
  isTask: z.boolean(),
  disabled: z.exactOptional(z.boolean()),
  workTimeTracking: z.exactOptional(workTimeTracking),
  actionPolicy: z.exactOptional(
    z.object({
      teamWorkTime: z.exactOptional(z.object({})),
    }),
  ),
  // Its items are sprints, and these relations put the items of other types into them.
  sprint: z.exactOptional(z.object({ itemRelationIds: z.array(id) })),
  overallSchedule: z.exactOptional(
    z.object({
      dateRangeFieldId: id,
      estimateFieldId: id,
      roleIds: z.array(id),
    }),
  ),
  fields: z.array(field),
  workflow: z.exactOptional(workflow),
})
const relation: z.ZodMiniType<
  Pick<
    Schemas['Relation'],
    'id' | 'name' | 'reverseName' | 'sourceTypeId' | 'targetTypeId'
  >
> = z.object({
  id,
  name: z.string(),
  reverseName: z.string(),
  sourceTypeId: id,
  targetTypeId: id,
})
const workspace = z.object({
  project,
  configRevision: z.exactOptional(positiveRevision),
  role: projectRole,
  types: z.array(recordType),
  modules: z.array(module),
  relations: z.array(relation),
})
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
      const { value } = await request('getProjectWorkspace', {
        params: { projectId },
        signal,
      })
      const parsed = workspace.parse(value)
      const plans = new Set(
        parsed.types.flatMap(({ sprint }) => sprint?.itemRelationIds ?? []),
      )
      const planned = new Set(
        parsed.relations
          .filter((relation) => plans.has(relation.id))
          .flatMap(({ sourceTypeId, targetTypeId }) => [
            sourceTypeId,
            targetTypeId,
          ]),
      )
      return {
        ...parsed,
        // Only show symbols the UI knows. Settings validate the keys they write separately.
        modules: parsed.modules.map(({ icon, ...rest }) => {
          const key = moduleIcons.find((one) => one === icon)
          return { ...rest, ...(key !== undefined && { icon: key }) }
        }),
        types: parsed.types.map(({ actionPolicy, sprint, ...rest }) => ({
          ...rest,
          ...(sprint
            ? { isSprint: true }
            : planned.has(rest.id) && { inSprints: true }),
          ...(actionPolicy?.teamWorkTime !== undefined && {
            teamWorkTime: true,
          }),
        })),
      }
    },
  }
}
