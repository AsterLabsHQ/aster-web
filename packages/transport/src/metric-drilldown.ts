import * as z from 'zod/mini'
import { recordFields, statusCategory, statusColor } from './fields'
import { metricId } from './metric-chart'
import { decimal, objectKind } from './metric-query'
import { response, revisions } from './metric-result'
import {
  id,
  moment,
  positiveRevision,
  type Body,
  type Schemas,
} from './operations'
import { moveReference } from './record-snapshot'

const cursor = z.exactOptional(z.string().check(z.maxLength(4096)))
export const drilldown: z.ZodMiniType<Body<'drilldownMetricBoardChart'>> =
  z.strictObject({
    ...revisions,
    keys: z
      .array(z.nullable(z.string().check(z.minLength(1), z.maxLength(4096))))
      .check(z.maxLength(4)),
    measureId: id,
    limit: z.int().check(z.gte(1), z.lte(100)),
    cursor,
  })

const count = z.int().check(z.nonnegative())
const object: z.ZodMiniType<Schemas['PanoramaMetricDrilldownObject']> = z
  .strictObject({
    kind: objectKind,
    id,
    parentRecordId: metricId,
    name: z.string(),
    status: z.string(),
    estimatedMinutes: z.exactOptional(count),
    allocatedMinutes: z.exactOptional(decimal),
    actualMinutes: z.exactOptional(count),
    memberId: z.exactOptional(id),
    entryCount: z.exactOptional(z.int().check(z.positive())),
    plannedStartDate: z.exactOptional(z.iso.date()),
    plannedDueDate: z.exactOptional(z.iso.date()),
  })
  .check(
    z.refine((item) => {
      const { kind, id, memberId, entryCount, actualMinutes } = item
      if (
        (kind.startsWith('subtask') || kind.startsWith('work_item')) &&
        !metricId.safeParse(id).success
      )
        return false
      if (kind === 'node_contributor' || kind === 'subtask_contributor')
        return (
          memberId !== undefined &&
          entryCount !== undefined &&
          actualMinutes !== undefined &&
          item.estimatedMinutes === undefined &&
          item.allocatedMinutes === undefined &&
          item.plannedStartDate === undefined &&
          item.plannedDueDate === undefined
        )
      if (entryCount !== undefined) return false
      return kind === 'node' || kind === 'subtask'
        ? memberId === undefined
        : memberId !== undefined && actualMinutes === undefined
    }),
  )

const status = {
  statusName: z.exactOptional(z.string()),
  statusCategory: z.exactOptional(statusCategory),
  statusColor,
}

const record: z.ZodMiniType<Schemas['WorkItemQuerySnapshot']> = z.object({
  ...recordFields,
  ...status,
  id: metricId,
  title: z.string(),
  createdAt: moment,
  canEdit: z.boolean(),
  businessLineId: z.exactOptional(id),
  hasNewWorkflowVersion: z.exactOptional(z.boolean()),
  parent: z.exactOptional(
    z.strictObject({ id: metricId, title: z.string(), relationId: id }),
  ),
  childCount: z.exactOptional(count),
  movedFrom: z.exactOptional(moveReference),
  movedTo: z.exactOptional(moveReference),
})
const project = z
  .object({
    id,
    name: z.string(),
    spaceId: id,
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

const item = z
  .object({
    project: z.exactOptional(project),
    projectId: z.exactOptional(id),
    spaceName: z.string(),
    typeName: z.string(),
    ...status,
    displayValues: z.exactOptional(z.record(z.string(), z.string())),
    groupValue: z.exactOptional(z.string()),
    record,
    object: z.exactOptional(object),
    contribution: z.exactOptional(decimal),
    contributions: z.exactOptional(
      z.record(id, decimal).check(
        z.refine((values) => {
          const size = Object.keys(values).length
          return size > 0 && size <= 8
        }),
      ),
    ),
  })
  .check(
    z.refine(
      ({ project, projectId, contribution, contributions }) =>
        (project === undefined) !== (projectId === undefined) &&
        (contribution === undefined) !== (contributions === undefined),
    ),
  )

const page: z.ZodMiniType<Schemas['MetricBoardChartDrilldownPage']> =
  z.strictObject({
    ...response,
    items: z.array(item).check(z.maxLength(100)),
    nextCursor: cursor,
  })

export function readPage(
  value: unknown,
  question: Body<'drilldownMetricBoardChart'>,
) {
  const answer = page.parse(value)
  if (
    answer.boardRevision !== question.boardRevision ||
    answer.chartRevision !== question.chartRevision ||
    answer.sourceRevision !== question.sourceRevision ||
    answer.items.length > question.limit
  )
    throw new Error('METRIC_DRILLDOWN_PAGE')
  return answer
}
