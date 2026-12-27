import * as z from 'zod/mini'
import { distinct, recordRevision } from './fields'
import { id, type Body, type Schemas } from './operations'
import { accessMode, initialAccess, seeds } from './panorama-access'
import { panoramaDefaults } from './panorama-query'
import { groupName } from './project-groups'
import { recordFilter } from './record-criteria'

const revision = recordRevision

const pair = { projectId: id, typeId: id }
type Pair = Pick<Schemas['PanoramaViewSource'], 'projectId' | 'typeId'>
function sourceKey({ projectId, typeId }: Pair) {
  return projectId + ':' + typeId
}
function uniqueSources(items: Pair[]) {
  return distinct(items.map(sourceKey))
}

const team = z.guid().check(
  z.lowercase(),
  z.refine((value) => value !== '00000000-0000-0000-0000-000000000000'),
)
const ids = z
  .array(id)
  .check(z.minLength(1), z.maxLength(100), z.refine(distinct))
const flag = z.exactOptional(z.boolean())
// These settings are projected on reads. Edits below leave them on the server.
const timeline = z
  .strictObject({
    scope: z.exactOptional(z.enum(['personal', 'team'])),
    teamIds: z.exactOptional(
      z.array(team).check(z.minLength(1), z.maxLength(20), z.refine(distinct)),
    ),
    memberIds: z.exactOptional(ids),
    includeDirectSubtasks: flag,
    includeUnscheduled: flag,
    includeNodeTasks: flag,
    onlyScheduledMembers: flag,
    nodeFilters: z.exactOptional(
      z
        .array(z.strictObject({ ...pair, nodeIds: ids }))
        .check(z.minLength(1), z.maxLength(200), z.refine(uniqueSources)),
    ),
    memberSort: z.exactOptional(
      z.enum([
        'allocated_minutes_asc',
        'allocated_minutes_desc',
        'scheduled_work_items_asc',
        'scheduled_work_items_desc',
      ]),
    ),
  })
  .check(
    z.refine(
      ({ scope, teamIds, memberIds }) =>
        scope === 'team' || (teamIds === undefined && memberIds === undefined),
    ),
  ) satisfies z.ZodMiniType<
  Partial<Schemas['PanoramaWorkloadTimelineDefaults']>
>

function staticFieldFilter(filter: Schemas['RecordQueryFilter']): boolean {
  const children = filter.all ?? filter.any
  if (children) return children.every(staticFieldFilter)
  return (
    filter.fieldId !== undefined &&
    filter.part === undefined &&
    filter.includeCurrentMember === undefined &&
    filter.relativeDate === undefined
  )
}
const nativeFilter: z.ZodMiniType<Schemas['RecordQueryFilter']> =
  recordFilter.check(z.refine(staticFieldFilter))
const source = { ...pair, filter: z.exactOptional(nativeFilter) }
const sources = z
  .array(z.strictObject(source))
  .check(z.maxLength(200), z.refine(uniqueSources))
const mappings = z
  .array(z.strictObject({ ...pair, fieldId: id }))
  .check(z.maxLength(200), z.refine(uniqueSources))
const requiredMappings = mappings.check(z.minLength(1))
function uniqueColumns(columns: { id?: string }[]) {
  return distinct(columns.flatMap(({ id }) => (id === undefined ? [] : [id])))
}
const column = { id, name: groupName }
const visibleColumn = z.strictObject({
  ...column,
  mappings: z.exactOptional(requiredMappings),
  unavailable: flag,
  operationsKind: z.exactOptional(
    z.enum(['text', 'number', 'percentage', 'date', 'boolean', 'select']),
  ),
})
const sort = z.exactOptional(
  z.enum(['created_desc', 'created_asc', 'title_asc', 'title_desc']),
)
export const visibility = z.enum(['private', 'shared'])
const settings = {
  name: groupName,
  spaceId: id,
  visibility,
  scope: z.exactOptional(z.enum(['condition', 'fixed'])),
  sort,
  defaultOperations: z.exactOptional(panoramaDefaults),
}
type Projection<T> = Omit<
  T,
  'defaultOperations' | 'workloadTimelineDefaults'
> & {
  defaultOperations?: Partial<Schemas['PanoramaViewOperations']>
  workloadTimelineDefaults?: Partial<
    Schemas['PanoramaWorkloadTimelineDefaults']
  >
}

export const view = z
  .object({
    ...settings,
    id,
    revision,
    canEdit: z.boolean(),
    canDelete: z.boolean(),
    canManageAccess: z.boolean(),
    accessMode: z.exactOptional(accessMode),
    sources: z.exactOptional(
      z
        .array(z.strictObject({ ...source, unavailable: flag }))
        .check(z.maxLength(200), z.refine(uniqueSources)),
    ),
    columns: z.exactOptional(
      z.array(visibleColumn).check(z.maxLength(20), z.refine(uniqueColumns)),
    ),
    workloadTimelineDefaults: z.exactOptional(timeline),
    hasWorkloadTimelineDefaults: flag,
    workloadNavigationPublished: flag,
  })
  .check(
    z.refine(
      ({ visibility, accessMode }) =>
        (visibility === 'shared') === (accessMode !== undefined),
    ),
  ) satisfies z.ZodMiniType<Projection<Schemas['PanoramaView']>>

export const create = z
  .strictObject({
    ...settings,
    sources: sources.check(z.minLength(1)),
    columns: z.exactOptional(
      z
        .array(z.strictObject({ ...column, mappings: requiredMappings }))
        .check(z.maxLength(20), z.refine(uniqueColumns)),
    ),
    access: z.exactOptional(initialAccess),
    records: z.exactOptional(seeds),
  })
  .check(
    z.refine(({ sources, columns, visibility, scope, access, records }) => {
      if (access !== undefined && visibility !== 'shared') return false
      if (records !== undefined && scope !== 'fixed') return false
      const keys = new Set(sources.map(sourceKey))
      return (columns ?? []).every(({ mappings }) =>
        mappings.every((mapping) => keys.has(sourceKey(mapping))),
      )
    }),
  ) satisfies z.ZodMiniType<Projection<Body<'createPanoramaView'>>>

const editedColumn = z
  .strictObject({
    id: z.exactOptional(id),
    name: z.exactOptional(groupName),
    mappings: z.exactOptional(mappings),
  })
  .check(
    z.refine(
      ({ id, name, mappings }) =>
        id !== undefined ||
        (name !== undefined && mappings !== undefined && mappings.length > 0),
    ),
  )
// The schema supplies false as the default for the optional rebindFields.
type Edit = Projection<Omit<Body<'updatePanoramaView'>, 'rebindFields'>> & {
  rebindFields?: boolean
}
export const edit = z
  .strictObject({
    revision,
    name: z.exactOptional(groupName),
    sort,
    sources: z.exactOptional(sources),
    columns: z.exactOptional(
      z.array(editedColumn).check(z.maxLength(20), z.refine(uniqueColumns)),
    ),
    defaultOperations: settings.defaultOperations,
    rebindFields: flag,
  })
  .check(
    z.refine(
      ({ rebindFields, defaultOperations }) =>
        rebindFields !== true || defaultOperations !== undefined,
    ),
  ) satisfies z.ZodMiniType<Edit>
