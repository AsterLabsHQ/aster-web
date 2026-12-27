import * as z from 'zod/mini'
import {
  distinct,
  optionColor,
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
import { fieldSorts, formulaSort, recordFilter } from './record-criteria'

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
  viewRevision: z.exactOptional(recordRevision),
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
type SetInput = Omit<
  Query,
  'fieldIds' | 'limit' | 'offset' | 'positionOf' | 'includeTotal'
>
function validSet(query: SetInput) {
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
type GroupInput = Pick<Body<'groupRecords'>, 'groupBy' | 'swimlaneBy'> & {
  query: SetInput
}
export const recordGroupBy = z.union([
  z.strictObject({ fieldId: id }),
  z.strictObject({ property: z.enum(['status', 'type', 'assignee']) }),
])
export const boardLaneBy = z.union([
  z.strictObject({ fieldId: id }),
  z.strictObject({ property: z.literal('assignee') }),
])
export const recordSet = z.strictObject(criteria).check(z.refine(validSet))
export type RecordSet = z.output<typeof recordSet>
export const recordGrouping = z
  .strictObject({
    query: recordSet,
    groupBy: recordGroupBy,
    swimlaneBy: z.exactOptional(boardLaneBy),
  })
  .check(
    z.refine(
      ({ groupBy, swimlaneBy }) =>
        swimlaneBy === undefined ||
        ('property' in groupBy && groupBy.property === 'status'),
    ),
  ) satisfies z.ZodMiniType<GroupInput>

// A new color is still a readable group. Its category and key carry the meaning.
type Group = Omit<Schemas['RecordGroup'], 'statusColor'> & {
  statusColor?: string
}
type Groups = Omit<
  Schemas['RecordGroupResult'],
  'groups' | 'swimlanes' | 'columnLimits'
> & { groups: Group[]; swimlanes?: Group[] }
const key = z.exactOptional(z.string().check(z.minLength(1)))
const entry = { key, count: z.int().check(z.positive()) }
const groupResult: z.ZodMiniType<Groups> = z.object({
  configRevision: positiveRevision,
  viewRevision: z.exactOptional(recordRevision),
  total: count,
  unreadable: count,
  hasMore: z.exactOptional(z.boolean()),
  groups: z
    .array(
      z.object({
        ...entry,
        statusName: z.exactOptional(z.string().check(z.minLength(1))),
        statusCategory: z.exactOptional(statusCategory),
        statusColor: optionColor,
      }),
    )
    .check(z.maxLength(1000)),
  swimlanes: z.exactOptional(z.array(z.object(entry)).check(z.maxLength(1000))),
  cells: z.exactOptional(
    z
      .array(z.object({ statusId: id, laneKey: key, count: entry.count }))
      .check(z.maxLength(1000)),
  ),
})

// Every card of a lane stands in one of its cells, and every cell in a known column.
function checkLanes({ groups, swimlanes, cells, total, unreadable }: Groups) {
  if (!swimlanes || !cells) throw new Error('RECORDS_LANES')
  const rest = new Map(swimlanes.map(({ key, count }) => [key, count]))
  const columns = new Map(groups.map(({ key, count }) => [key, count]))
  const seen = new Set<string>()
  for (const { statusId, laneKey, count } of cells) {
    const place = JSON.stringify([statusId, laneKey])
    const left = rest.get(laneKey)
    if (
      seen.has(place) ||
      left === undefined ||
      count > (columns.get(statusId) ?? 0)
    )
      throw new Error('RECORDS_LANES')
    seen.add(place)
    rest.set(laneKey, left - count)
  }
  const cards = swimlanes.reduce((sum, { count }) => sum + count, 0)
  if (
    rest.size !== swimlanes.length ||
    [...rest.values()].some((left) => left !== 0) ||
    cards < total - unreadable ||
    swimlanes.some(({ key }, at) => key === undefined && at < rest.size - 1)
  )
    throw new Error('RECORDS_LANES')
}

export function readGroups(
  value: unknown,
  { groupBy, swimlaneBy }: z.output<typeof recordGrouping>,
) {
  const { hasMore, ...result } = groupResult.parse(value)
  const { groups, total, unreadable } = result
  if (swimlaneBy) checkLanes(result)
  // Items whose lane is not readable still stand in the counts of their columns.
  const readable = swimlaneBy ? total : total - unreadable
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
    total < unreadable ||
    entries < readable ||
    ((property === 'status' || property === 'type') && entries !== readable)
  )
    throw new Error('RECORDS_GROUP_COUNTS')
  return result
}
