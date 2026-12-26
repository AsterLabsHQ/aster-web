import * as z from 'zod/mini'
import {
  distinct,
  optionColor,
  recordFields,
  recordRevision,
  statusCategory,
} from './fields'
import {
  id,
  moment,
  positiveRevision,
  recordId,
  type Body,
  type Schemas,
} from './operations'
import { fieldSorts, formulaSort, recordFilter } from './record-criteria'

const statusColor = z.exactOptional(
  z.enum([
    'gray',
    'red',
    'orange',
    'yellow',
    'green',
    'teal',
    'blue',
    'purple',
    'pink',
    'brown',
  ]),
)
const count = z.int().check(z.nonnegative())
type Snapshot = Schemas['WorkItemQuerySnapshot']
const recordRow: z.ZodMiniType<
  Pick<
    Snapshot,
    | keyof typeof recordFields
    | 'title'
    | 'createdAt'
    | 'canEdit'
    | 'hasNewWorkflowVersion'
    | 'statusColor'
  > &
    Required<Pick<Snapshot, 'statusName' | 'statusCategory'>>
> = z.object({
  ...recordFields,
  title: z.string(),
  createdAt: moment,
  canEdit: z.boolean(),
  hasNewWorkflowVersion: z.exactOptional(z.boolean()),
  // The project query includes the name and category from the pinned workflow.
  statusName: z.string().check(z.minLength(1)),
  statusCategory,
  statusColor,
})
export const recordPage = z.object({
  configRevision: positiveRevision,
  items: z.array(recordRow).check(z.maxLength(100)),
  total: z.exactOptional(count),
  position: z.exactOptional(count),
})
export type Query = Pick<
  Body<'queryRecords'>,
  | 'typeIds'
  | 'viewId'
  | 'quickFilterIds'
  | 'fieldIds'
  | 'formulaSort'
  | 'sort'
  | 'search'
  | 'filter'
  | 'fieldSorts'
  | 'limit'
  | 'offset'
  | 'includeTotal'
  | 'positionOf'
>
const criteria = {
  typeIds: z.array(id).check(z.length(1)),
  viewId: z.exactOptional(id),
  quickFilterIds: z.exactOptional(
    z.array(id).check(z.maxLength(10), z.refine(distinct)),
  ),
  sort: z.exactOptional(
    z.enum(['created_desc', 'created_asc', 'title_asc', 'title_desc']),
  ),
  formulaSort: z.exactOptional(formulaSort),
  search: z.exactOptional(z.string().check(z.minLength(1), z.maxLength(200))),
  filter: z.exactOptional(recordFilter),
  fieldSorts: z.exactOptional(fieldSorts),
}
type RecordSet = Omit<
  Query,
  'fieldIds' | 'limit' | 'offset' | 'positionOf' | 'includeTotal'
>
function validSet(query: RecordSet) {
  return (
    (query.quickFilterIds === undefined || query.viewId !== undefined) &&
    [query.sort, query.formulaSort, query.fieldSorts].filter(
      (order) => order !== undefined,
    ).length <= 1
  )
}
export const recordQuery: z.ZodMiniType<Query> = z
  .strictObject({
    ...criteria,
    fieldIds: z.exactOptional(z.array(id).check(z.maxLength(84))),
    limit: z.int().check(z.gte(1), z.lte(100)),
    offset: z.exactOptional(z.int().check(z.gte(0), z.lte(1_000_000))),
    includeTotal: z.boolean(),
    positionOf: z.exactOptional(recordId),
  })
  .check(z.refine(validSet))

// A count takes precisely the conditions of the windows, without their field projection or paging.
// The generated allOf keeps RecordQueryInput's paging defaults. RecordSetQuery forbids them.
type GroupInput = Pick<Body<'groupRecords'>, 'groupBy'> & { query: RecordSet }
export const recordGrouping = z.strictObject({
  query: z.strictObject(criteria).check(z.refine(validSet)),
  groupBy: z.union([
    z.strictObject({ fieldId: id }),
    z.strictObject({ property: z.enum(['status', 'type', 'assignee']) }),
  ]),
}) satisfies z.ZodMiniType<GroupInput>

// A new color is still a readable group. Its category and key carry the meaning.
type Group = Omit<Schemas['RecordGroup'], 'statusColor'> & {
  statusColor?: string
}
type Groups = Omit<Schemas['RecordGroupResult'], 'groups'> & { groups: Group[] }
const groupResult: z.ZodMiniType<Groups> = z.object({
  configRevision: positiveRevision,
  viewRevision: z.exactOptional(recordRevision),
  total: count,
  unreadable: count,
  hasMore: z.exactOptional(z.boolean()),
  groups: z
    .array(
      z.object({
        key: z.exactOptional(z.string().check(z.minLength(1))),
        count: z.int().check(z.positive()),
        statusName: z.exactOptional(z.string().check(z.minLength(1))),
        statusCategory: z.exactOptional(statusCategory),
        statusColor: optionColor,
      }),
    )
    .check(z.maxLength(1000)),
})

export function readGroups(
  value: unknown,
  { groupBy }: z.output<typeof recordGrouping>,
) {
  const { hasMore, ...result } = groupResult.parse(value)
  const { groups, total, unreadable } = result
  const readable = total - unreadable
  const property = 'property' in groupBy ? groupBy.property : undefined
  const keys = new Set<string | undefined>()
  let entries = 0
  for (const group of groups) {
    const { key } = group
    if (
      keys.has(key) ||
      group.count > readable ||
      (key === undefined && group !== groups.at(-1)) ||
      (property !== undefined &&
        key !== undefined &&
        !id.safeParse(key).success) ||
      (property === 'type' && key === undefined) ||
      (property === 'status' &&
        (key === undefined ||
          group.statusName === undefined ||
          group.statusCategory === undefined))
    )
      throw new Error('RECORDS_GROUP')
    keys.add(key)
    entries += group.count
  }
  // Multiple assignees, options or tags can put one item in several groups.
  if (
    hasMore === true ||
    readable < 0 ||
    entries < readable ||
    ((property === 'status' || property === 'type') && entries !== readable)
  )
    throw new Error('RECORDS_GROUP_COUNTS')
  return result
}
