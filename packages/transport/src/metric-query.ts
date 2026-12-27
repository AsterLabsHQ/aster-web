import * as z from 'zod/mini'
import { distinct } from './fields'
import { id, type Schemas } from './operations'
import { groupedFilter, type Conditions } from './record-criteria'

const predicate = z.union([
  z.strictObject({ fieldId: id, operator: z.enum(['is_empty', 'is_set']) }),
  z.strictObject({
    fieldId: id,
    operator: z.enum(['eq', 'ne', 'lt', 'lte', 'gt', 'gte', 'contains']),
    value: z.union([z.string(), z.number(), z.boolean()]),
  }),
])
const filter: z.ZodMiniType<Conditions<z.output<typeof predicate>>> =
  groupedFilter(predicate) satisfies z.ZodMiniType<
    Schemas['PanoramaQueryFilter']
  >

const granularity = z.exactOptional(z.enum(['day', 'week', 'month', 'quarter']))
const dimension = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('project') }),
  z.strictObject({ kind: z.literal('column'), columnId: id, granularity }),
  z.strictObject({
    kind: z.literal('property'),
    property: z.enum(['created_at', 'updated_at', 'start_date', 'due_date']),
    granularity,
  }),
]) satisfies z.ZodMiniType<Schemas['PanoramaMetricDimension']>

export const decimal = z
  .string()
  .check(
    z.maxLength(4096),
    z.regex(/^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?$/),
  )
const operand = z.union([
  z.strictObject({ measureId: id }),
  z.strictObject({ value: decimal }),
])
const measure = z.discriminatedUnion('operation', [
  z.strictObject({
    id,
    operation: z.literal('count'),
    filter: z.exactOptional(filter),
  }),
  z.strictObject({
    id,
    operation: z.enum(['sum', 'avg', 'min', 'max']),
    columnId: id,
    filter: z.exactOptional(filter),
  }),
  z.strictObject({
    id,
    operation: z.literal('formula'),
    formula: z.strictObject({
      operator: z.enum(['add', 'subtract', 'multiply', 'divide']),
      left: operand,
      right: operand,
    }),
  }),
]) satisfies z.ZodMiniType<Schemas['PanoramaMetricMeasure']>

const dates = z.strictObject({ startDate: z.iso.date(), endDate: z.iso.date() })
const teamId = z.guid().check(
  z.lowercase(),
  z.refine((value) => value !== '00000000-0000-0000-0000-000000000000'),
)
const workloads = [
  'work_item_personal_workload',
  'work_item_team_workload',
] as const
const nodePlans = [
  'node_personal_plan',
  'node_personal_workload',
  'node_team_workload',
] as const
export const objectKind = z.enum([
  'node',
  'subtask',
  'node_contributor',
  'subtask_contributor',
  ...workloads,
  ...nodePlans,
])

// OpenAPI emits required properties for defaults that are optional on the wire.
type Query = Schemas['PanoramaMetricQueryInput']
type Defaults = 'object' | 'includeDirectSubtasks'
export const metricQuery = z
  .strictObject({
    object: z.exactOptional(z.union([z.literal('work_item'), objectKind])),
    includeDirectSubtasks: z.exactOptional(z.boolean()),
    teamIds: z.exactOptional(
      z
        .array(teamId)
        .check(z.minLength(1), z.maxLength(20), z.refine(distinct)),
    ),
    dateRange: z.exactOptional(dates),
    actualDateRange: z.exactOptional(dates),
    search: z.exactOptional(
      z.string().check(z.refine((text) => Array.from(text).length <= 200)),
    ),
    filter: z.exactOptional(filter),
    dimension: z.exactOptional(dimension),
    dimensions: z.exactOptional(
      z.array(dimension).check(
        z.minLength(1),
        z.maxLength(4),
        z.refine((items) =>
          distinct(items.map((item) => JSON.stringify(item))),
        ),
      ),
    ),
    measures: z.array(measure).check(
      z.minLength(1),
      z.maxLength(8),
      z.refine((items) => distinct(items.map(({ id }) => id))),
    ),
  })
  .check(
    z.refine((query) => {
      const kind = query.object ?? 'work_item'
      const work =
        kind === 'work_item_personal_workload' ||
        kind === 'work_item_team_workload'
      const team =
        kind === 'work_item_team_workload' || kind === 'node_team_workload'
      const direct = kind === 'node' || kind === 'subtask'
      const contributor =
        kind === 'node_contributor' || kind === 'subtask_contributor'
      return (
        !(query.dimension && query.dimensions) &&
        (query.includeDirectSubtasks !== true || work) &&
        (!query.teamIds || team) &&
        (!query.dateRange || (kind !== 'work_item' && !contributor)) &&
        (!query.actualDateRange || direct || contributor)
      )
    }),
  ) satisfies z.ZodMiniType<
  Omit<Query, Defaults> & Partial<Pick<Query, Defaults>>
>
