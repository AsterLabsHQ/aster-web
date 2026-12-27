import * as z from 'zod/mini'
import { field, workflow, type FormField, type Workflow } from './fields'
import {
  displayKind,
  id,
  moduleIcons,
  positiveRevision,
  project,
  projectRole,
  type Schemas,
} from './operations'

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
export function workspaceOf(value: unknown) {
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
}
