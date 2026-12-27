import * as z from 'zod/mini'
import { distinct } from './fields'
import { createTransport, type Cancellation, type Token } from './index'
import {
  createChart,
  metricId,
  metricName,
  readChart,
  readCharts,
  updateChart,
  type ChartInput,
  type Receipt,
} from './metric-chart'
import { drilldown, readPage } from './metric-drilldown'
import { metricResult } from './metric-result'
import {
  id,
  moment,
  positiveRevision,
  read,
  remove,
  send,
  type Body,
  type Registry,
  type Schemas,
} from './operations'

const filters = z.exactOptional(
  z.strictObject({
    createdFrom: z.exactOptional(moment),
    createdBefore: z.exactOptional(moment),
    assigneeMemberIds: z.exactOptional(
      z.array(id).check(z.maxLength(200), z.refine(distinct)),
    ),
    workItemTypes: z.exactOptional(
      z.array(z.strictObject({ projectId: id, typeId: id })).check(
        z.maxLength(200),
        z.refine((types) =>
          distinct(
            types.map(({ projectId, typeId }) =>
              JSON.stringify([projectId, typeId]),
            ),
          ),
        ),
      ),
    ),
  }),
)

const board: z.ZodMiniType<Schemas['MetricBoard']> = z
  .strictObject({
    id: metricId,
    name: metricName,
    spaceId: id,
    projectId: z.exactOptional(id),
    filters,
    revision: positiveRevision,
    accessMode: z.enum(['project', 'space', 'restricted']),
    canEdit: z.boolean(),
    canDelete: z.boolean(),
    canManageAccess: z.boolean(),
  })
  .check(
    z.refine(
      ({ projectId, accessMode }) =>
        accessMode === 'restricted' ||
        (projectId === undefined
          ? accessMode === 'space'
          : accessMode === 'project'),
    ),
  )
const boards = z.strictObject({ items: z.array(board) })
const create = z.strictObject({ name: metricName })
const update: z.ZodMiniType<Body<'updateMetricBoard'>> = z.strictObject({
  name: metricName,
  revision: positiveRevision,
  filters,
})

const project = '/open/v1/projects/{projectId}/metric-boards'
const one = '/open/v1/metric-boards/{boardId}'
const charts = one + '/charts'
const chart = charts + '/{chartId}'
const boardConflict = { stale_metric_board_revision: 'diff' } as const
const chartConflict = { stale_metric_chart_revision: 'diff' } as const
const registry: Registry = [
  ['listProjectMetricBoards', read(project)],
  [
    'createProjectMetricBoard',
    { ...send('POST', project, create), statuses: [201] },
  ],
  ['getMetricBoard', read(one)],
  [
    'updateMetricBoard',
    {
      ...send('PUT', one, update),
      preconditions: ['configurationRevision'],
      conflicts: boardConflict,
    },
  ],
  [
    'deleteMetricBoard',
    { ...remove(one), query: ['revision'], conflicts: boardConflict },
  ],
  ['listMetricBoardCharts', read(charts)],
  [
    'createMetricBoardChart',
    { ...send('POST', charts, createChart), statuses: [201] },
  ],
  [
    'updateMetricBoardChart',
    {
      ...send('PUT', chart, updateChart),
      preconditions: ['configurationRevision'],
      conflicts: chartConflict,
    },
  ],
  [
    'deleteMetricBoardChart',
    { ...remove(chart), query: ['revision'], conflicts: chartConflict },
  ],
  ['queryMetricBoardChart', send('POST', chart + ':query', z.strictObject({}))],
  [
    'drilldownMetricBoardChart',
    {
      ...send('POST', chart + ':drilldown', drilldown),
      conflicts: {
        ...boardConflict,
        ...chartConflict,
        stale_metric_board_source: 'rebuild',
        stale_query_cursor: 'rebuild',
      },
    },
  ],
]

function readBoard(value: unknown, boardId: string) {
  const result = board.parse(value)
  if (result.id !== boardId) throw new Error('METRIC_BOARD_ID')
  return result
}

type Target = { boardId: string; chartId: string }
const target = z.strictObject({ boardId: metricId, chartId: metricId })
const paramsOf = (boardId: string) => ({ boardId: metricId.parse(boardId) })
const queryOf = (revision: number) => ({
  revision: String(positiveRevision.parse(revision)),
})

export function connectMetricBoards(token: Token) {
  const request = createTransport(registry, token)
  return {
    listProjectMetricBoards: async (
      projectId: string,
      signal: Cancellation,
    ) => {
      const { value } = await request('listProjectMetricBoards', {
        params: { projectId },
        signal,
      })
      const { items } = boards.parse(value)
      if (
        items.some((board) => board.projectId !== projectId) ||
        !distinct(items.map(({ id }) => id))
      )
        throw new Error('METRIC_BOARD_LIST')
      return items
    },
    createProjectMetricBoard: async (
      projectId: string,
      body: Pick<Body<'createProjectMetricBoard'>, 'name'>,
    ) => {
      const { value } = await request('createProjectMetricBoard', {
        params: { projectId },
        body,
      })
      const result = board.parse(value)
      if (result.projectId !== projectId)
        throw new Error('METRIC_BOARD_PROJECT')
      return result
    },
    getMetricBoard: async (boardId: string, signal: Cancellation) => {
      const { value } = await request('getMetricBoard', {
        params: paramsOf(boardId),
        signal,
      })
      return readBoard(value, boardId)
    },
    updateMetricBoard: async (
      boardId: string,
      body: Body<'updateMetricBoard'>,
    ) => {
      const { value } = await request('updateMetricBoard', {
        params: paramsOf(boardId),
        body,
      })
      return readBoard(value, boardId)
    },
    deleteMetricBoard: async (boardId: string, revision: number) => {
      await request('deleteMetricBoard', {
        params: paramsOf(boardId),
        query: queryOf(revision),
      })
      return true as const
    },
    listMetricBoardCharts: async (
      boardId: string,
      signal: Cancellation,
    ): Promise<Receipt[]> => {
      const { value } = await request('listMetricBoardCharts', {
        params: paramsOf(boardId),
        signal,
      })
      return readCharts(value, boardId)
    },
    createMetricBoardChart: async (boardId: string, body: ChartInput) => {
      const { value } = await request('createMetricBoardChart', {
        params: paramsOf(boardId),
        body,
      })
      return readChart(value, boardId)
    },
    updateMetricBoardChart: async (
      params: Target,
      body: ChartInput & { revision: number },
    ) => {
      const { value } = await request('updateMetricBoardChart', {
        params: target.parse(params),
        body,
      })
      return readChart(value, params.boardId, params.chartId)
    },
    deleteMetricBoardChart: async (params: Target, revision: number) => {
      await request('deleteMetricBoardChart', {
        params: target.parse(params),
        query: queryOf(revision),
      })
      return true as const
    },
    queryMetricBoardChart: async (params: Target, signal: Cancellation) => {
      const { value } = await request('queryMetricBoardChart', {
        params: target.parse(params),
        body: {},
        signal,
      })
      return metricResult.parse(value)
    },
    drilldownMetricBoardChart: async (
      params: Target,
      body: Body<'drilldownMetricBoardChart'>,
      signal: Cancellation,
    ) => {
      const { value } = await request('drilldownMetricBoardChart', {
        params: target.parse(params),
        body,
        signal,
      })
      return readPage(value, body)
    },
  }
}
