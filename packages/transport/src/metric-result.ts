import * as z from 'zod/mini'
import { metricId } from './metric-chart'
import { decimal } from './metric-query'
import { id, moment, positiveRevision, type Schemas } from './operations'

export const revisions = {
  boardRevision: positiveRevision,
  chartRevision: positiveRevision,
  sourceRevision: z
    .string()
    .check(z.regex(/^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/)),
}
export const response = {
  ...revisions,
  permissionFiltered: z.exactOptional(z.boolean()),
}

const key = z.nullable(z.string().check(z.maxLength(4096)))
const counts = {
  rowCount: z.int().check(z.nonnegative()),
  values: z
    .record(id, z.nullable(decimal))
    .check(z.refine((values) => Object.keys(values).length <= 8)),
}
const bucket = z
  .strictObject({
    key,
    keys: z.exactOptional(z.array(key).check(z.minLength(1), z.maxLength(4))),
    ...counts,
  })
  .check(z.refine(({ key, keys }) => !keys || key === null))

const axis = z
  .array(z.array(key).check(z.minLength(1), z.maxLength(3)))
  .check(z.maxLength(200))
const index = z.int().check(z.gte(0), z.lte(199))
const pivot = z
  .strictObject({
    rows: axis,
    columns: axis,
    cells: z
      .array(z.strictObject({ row: index, column: index, ...counts }))
      .check(z.maxLength(200)),
  })
  .check(
    z.refine(({ rows, columns, cells }) =>
      cells.every(
        ({ row, column }) => row < rows.length && column < columns.length,
      ),
    ),
  )

export const metricResult: z.ZodMiniType<Schemas['MetricBoardChartResult']> =
  z.strictObject({
    ...response,
    buckets: z.array(bucket).check(z.maxLength(200)),
    pivot: z.exactOptional(pivot),
    snapshot: z.exactOptional(
      z.strictObject({
        id: metricId,
        chartRevision: positiveRevision,
        capturedAt: moment,
      }),
    ),
  })
