import * as z from 'zod/mini'
import {
  distinct,
  recordFields,
  recordRevision,
  statusCategory,
  statusColor,
} from './fields'
import {
  id,
  moment,
  positiveRevision,
  recordId,
  type Body,
  type Schemas,
} from './operations'
import { groupedFilter } from './record-criteria'
import { moveReference } from './record-snapshot'

const comparison = z
  .strictObject({
    fieldId: id,
    operator: z.enum([
      'eq',
      'ne',
      'lt',
      'lte',
      'gt',
      'gte',
      'contains',
      'is_empty',
      'is_set',
    ]),
    value: z.exactOptional(z.union([z.string(), z.boolean(), z.number()])),
  })
  .check(
    z.refine(({ operator, value }) => {
      if (operator === 'is_empty' || operator === 'is_set')
        return value === undefined
      if (operator === 'contains') return typeof value === 'string'
      return value !== undefined
    }),
  )
export type MappedFilter =
  | { all: MappedFilter[] }
  | { any: MappedFilter[] }
  | z.output<typeof comparison>
const filter: z.ZodMiniType<MappedFilter> = groupedFilter(comparison)
const operations = {
  filter: z.exactOptional(filter),
  sortColumnId: z.exactOptional(id),
  sortDirection: z.exactOptional(z.enum(['asc', 'desc'])),
  groupColumnId: z.exactOptional(id),
}
type Defaults = Partial<Schemas['PanoramaViewOperations']>
function validSort({ sortColumnId, sortDirection }: Defaults) {
  return sortDirection === undefined || sortColumnId !== undefined
}
export const panoramaDefaults = z
  .strictObject(operations)
  .check(z.refine(validSort)) satisfies z.ZodMiniType<Defaults>

export const pageLimit = z.int().check(z.gte(1), z.lte(100))
const cursor = z.string().check(z.minLength(1), z.maxLength(4096))
export const panoramaQuery = z
  .strictObject({
    ...operations,
    search: z.exactOptional(
      z.string().check(z.refine((s) => Array.from(s).length <= 200)),
    ),
    limit: z.exactOptional(pageLimit),
    cursor: z.exactOptional(cursor),
    skipViewDefaults: z.exactOptional(z.boolean()),
  })
  .check(z.refine(validSort)) satisfies z.ZodMiniType<
  Body<'queryPanoramaViewRecords'>
>

const project = z
  .object({
    id,
    spaceId: id,
    name: z.string(),
    templateId: z.exactOptional(id),
    templateRevision: z.exactOptional(positiveRevision),
    lifecycleRevision: z.exactOptional(positiveRevision),
  })
  .check(
    z.refine(
      ({ templateId, templateRevision }) =>
        (templateId === undefined) === (templateRevision === undefined),
    ),
  )
const status = {
  statusName: z.exactOptional(z.string()),
  statusCategory: z.exactOptional(statusCategory),
  statusColor,
}
const record = z.object({
  ...recordFields,
  ...status,
  title: z.string(),
  businessLineId: z.exactOptional(id),
  createdAt: moment,
  canEdit: z.boolean(),
  hasNewWorkflowVersion: z.exactOptional(z.boolean()),
  parent: z.exactOptional(
    z.strictObject({ id: recordId, title: z.string(), relationId: id }),
  ),
  childCount: z.exactOptional(z.int().check(z.nonnegative())),
  movedFrom: z.exactOptional(moveReference),
  movedTo: z.exactOptional(moveReference),
})
const item = z.object({
  ...status,
  project,
  // The project ID alone is only for application identities.
  projectId: z.exactOptional(z.never()),
  typeName: z.string(),
  spaceName: z.string(),
  groupValue: z.exactOptional(z.string()),
  displayValues: z.exactOptional(z.record(id, z.string())),
  record,
})
export const panoramaPage = z.object({
  viewRevision: recordRevision,
  items: z.array(item).check(
    z.maxLength(100),
    z.refine((items) =>
      distinct(
        items.map(({ project, record }) => project.id + ':' + record.id),
      ),
    ),
  ),
  nextCursor: z.exactOptional(cursor),
}) satisfies z.ZodMiniType<Schemas['PanoramaViewPage']>
