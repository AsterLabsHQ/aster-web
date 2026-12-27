import * as z from 'zod/mini'
import { distinct } from './fields'
import { metricQuery } from './metric-query'
import { id, positiveRevision, recordId, type Schemas } from './operations'
import { recordFilter } from './record-criteria'

export const metricId = recordId.check(z.lowercase())
export const metricName = z.string().check(
  z.minLength(1),
  z.refine((value) => Array.from(value).length <= 120),
)
const projectType = { projectId: id, typeId: id }
const source = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('project'), projectId: id }),
  z.strictObject({
    kind: z.literal('project_view'),
    projectId: id,
    viewId: id,
  }),
  z.strictObject({ kind: z.literal('panorama_view'), viewId: id }),
  z.strictObject({
    kind: z.literal('cross_project'),
    sources: z
      .array(
        z.strictObject({
          ...projectType,
          filter: z.exactOptional(recordFilter),
          unavailable: z.exactOptional(z.boolean()),
        }),
      )
      .check(z.minLength(1), z.maxLength(200)),
    columns: z.exactOptional(
      z
        .array(
          z.strictObject({
            id,
            name: metricName,
            mappings: z
              .array(z.strictObject({ ...projectType, fieldId: id }))
              .check(z.minLength(1), z.maxLength(200)),
          }),
        )
        .check(z.maxLength(20)),
    ),
  }),
]) satisfies z.ZodMiniType<Schemas['MetricBoardChartSource']>

const index = z.int().check(z.gte(0), z.lte(3))
const indices = z
  .array(index)
  .check(z.refine((values) => new Set(values).size === values.length))
const axis = indices.check(z.minLength(1), z.maxLength(3))
const direction = z.enum(['asc', 'desc'])
const sort = z.union([
  z.strictObject({ direction, dimension: index }),
  z.strictObject({ direction, measureId: id }),
])
type Display = Schemas['MetricChartDisplay']
const displaySchema = z.strictObject({
  type: z.enum([
    'bar',
    'horizontal_bar',
    'line',
    'area',
    'donut',
    'indicator',
    'table',
    'funnel',
    'pivot',
  ]),
  dimensions: z.exactOptional(indices.check(z.maxLength(4))),
  measureIds: z.exactOptional(
    z.array(id).check(z.maxLength(8), z.refine(distinct)),
  ),
  sort: z.exactOptional(sort),
  topN: z.exactOptional(z.int().check(z.gte(1), z.lte(200))),
  showValues: z.exactOptional(z.boolean()),
  pivot: z.exactOptional(
    z.strictObject({
      rowDimensions: axis,
      columnDimensions: axis,
    }),
  ),
}) satisfies z.ZodMiniType<
  Omit<Display, 'showValues'> & Partial<Pick<Display, 'showValues'>>
>

// Empty mappings inherit query order. Viewers may see only the display, so
// an undisclosed dimension count must stay distinct from an ungrouped query.
function validMapping(
  display: z.output<typeof displaySchema>,
  query: z.output<typeof metricQuery> | undefined,
) {
  const { type, sort, topN, pivot } = display
  const dimensions =
    display.dimensions !== undefined && display.dimensions.length > 0
      ? display.dimensions
      : undefined
  const axes = pivot && [...pivot.rowDimensions, ...pivot.columnDimensions]
  const count = query
    ? (query.dimensions?.length ?? (query.dimension ? 1 : 0))
    : (axes?.length ?? (type === 'table' ? undefined : dimensions?.length))
  if (count !== undefined && dimensions?.some((i) => i >= count) === true)
    return false
  if (type !== 'table' && dimensions && dimensions.length !== count)
    return false
  if (count === 0 && topN !== undefined) return false

  const known = query?.measures.map(({ id }) => id)
  const measures =
    display.measureIds !== undefined && display.measureIds.length > 0
      ? display.measureIds
      : known
  if (known && measures?.some((id) => !known.includes(id)) === true)
    return false
  if (
    sort &&
    'measureId' in sort &&
    measures &&
    !measures.includes(sort.measureId)
  )
    return false
  if (sort && 'dimension' in sort) {
    if (
      dimensions
        ? !dimensions.includes(sort.dimension)
        : count !== undefined && sort.dimension >= count
    )
      return false
  }

  if (type === 'pivot')
    return (
      axes !== undefined &&
      axes.length === count &&
      new Set(axes).size === count &&
      axes.every((i) => i < axes.length)
    )
  if (pivot) return false
  if (type === 'table') return true
  const single = type === 'donut' || type === 'funnel' || type === 'indicator'
  if (single && measures && measures.length !== 1) return false
  if (type === 'indicator')
    return (count === undefined || count === 0) && !sort && topN === undefined
  const limit = single ? 1 : 2
  if (sort && 'dimension' in sort && sort.dimension >= limit) return false
  return count === undefined || (count >= 1 && count <= limit)
}

// The generated empty object type omits the opaque layout's arbitrary properties.
const layout = z.exactOptional(z.record(z.string(), z.unknown()))
const mode = z.enum(['live', 'snapshot'])
const settings = {
  name: metricName,
  source,
  query: metricQuery,
  display: displaySchema,
  layout,
  updateMode: z.exactOptional(mode),
}
export const createChart = z
  .strictObject(settings)
  .check(z.refine(({ display, query }) => validMapping(display, query)))
export const updateChart = z
  .strictObject({
    ...settings,
    revision: positiveRevision,
  })
  .check(z.refine(({ display, query }) => validMapping(display, query)))

// The domain never interprets native filters on a cross-project source.
type Chart = z.output<typeof createChart>
type Sources = Extract<Chart['source'], { kind: 'cross_project' }>
type Native = Omit<Sources['sources'][number], 'filter'> & { filter?: unknown }
export type ChartInput = Omit<Chart, 'source'> & {
  source:
    | Exclude<Chart['source'], Sources>
    | (Omit<Sources, 'sources'> & { sources: Native[] })
}

export type Receipt = Omit<
  Schemas['MetricBoardChart'],
  'source' | 'query' | 'display' | 'layout'
> &
  Partial<ChartInput>
const chart: z.ZodMiniType<Receipt> = z
  .strictObject({
    id: metricId,
    name: z.string(),
    owner: z.strictObject({ kind: z.literal('metric_board'), id: metricId }),
    revision: positiveRevision,
    available: z.boolean(),
    updateMode: mode,
    layout,
    source: z.exactOptional(source),
    query: z.exactOptional(metricQuery),
    display: z.exactOptional(displaySchema),
  })
  .check(
    z.refine(({ available, source, query, display }) =>
      available
        ? display !== undefined && validMapping(display, query)
        : !source && !query && !display,
    ),
  )
export function readChart(value: unknown, boardId: string, chartId?: string) {
  const item = chart.parse(value)
  if (
    item.owner.id !== boardId ||
    (chartId !== undefined && item.id !== chartId)
  )
    throw new Error('METRIC_CHART_ID')
  return item
}

const list = z.strictObject({ items: z.array(chart).check(z.maxLength(50)) })
export function readCharts(value: unknown, boardId: string) {
  const { items } = list.parse(value)
  if (
    items.some(({ owner }) => owner.id !== boardId) ||
    !distinct(items.map(({ id }) => id))
  )
    throw new Error('METRIC_CHART_LIST')
  return items
}
