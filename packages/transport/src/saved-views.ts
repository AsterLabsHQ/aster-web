import * as z from 'zod/mini'
import { conflicts, distinct, recordRevision } from './fields'
import { createTransport, type Cancellation, type Token } from './index'
import {
  displayKind,
  id,
  read,
  remove,
  send,
  type Body,
  type Registry,
  type Schemas,
} from './operations'
import {
  fieldOrder,
  fieldSorts,
  formulaSort,
  recordFilter,
  type Filter,
} from './record-criteria'
import { boardLaneBy, recordGroupBy } from './record-query'

const columns = z.array(id).check(z.maxLength(84), z.refine(distinct))
const nodeFilter = z.strictObject({
  scheduleRequired: z.exactOptional(z.boolean()),
  name: z.exactOptional(z.string().check(z.maxLength(120))),
  statuses: z.exactOptional(
    z
      .array(z.enum(['inactive', 'waiting', 'active', 'completed', 'skipped']))
      .check(z.maxLength(5), z.refine(distinct)),
  ),
  assigneeIds: z.exactOptional(
    z.array(id).check(z.maxLength(100), z.refine(distinct)),
  ),
  scheduled: z.exactOptional(z.boolean()),
})
// A missing layout keeps its previous value on a settings-only update.
type Schedule = Partial<Schemas['ProjectViewScheduleSettings']>
const schedule = z.strictObject({
  layout: z.exactOptional(z.enum(['table', 'gantt', 'calendar'])),
  calendar: z.exactOptional(
    z.strictObject({ startFieldId: id, endFieldId: z.exactOptional(id) }),
  ),
  columns: z.exactOptional(columns),
  levels: z.exactOptional(
    z
      .array(
        z.strictObject({
          level: z.int().check(z.gte(2), z.lte(10)),
          columns,
        }),
      )
      .check(z.maxLength(9)),
  ),
  nodeFilter: z.exactOptional(nodeFilter),
  showTasks: z.exactOptional(z.boolean()),
  showDependencies: z.exactOptional(z.boolean()),
  zoom: z.exactOptional(z.enum(['day', 'week', 'month', 'quarter', 'year'])),
  colorBy: z.exactOptional(recordGroupBy),
}) satisfies z.ZodMiniType<Schedule>

// An empty one takes the lanes and the limits away.
const board = z.strictObject({
  swimlaneBy: z.exactOptional(boardLaneBy),
  columnLimits: z.exactOptional(
    z
      .array(
        z.strictObject({
          statusId: id,
          limit: z.int().check(z.gte(1), z.lte(2_147_483_647)),
        }),
      )
      .check(
        z.maxLength(1000),
        z.refine((limits) => distinct(limits.map((one) => one.statusId))),
      ),
  ),
}) satisfies z.ZodMiniType<Schemas['ProjectBoardViewSettings']>
// Lanes and limits belong to the statuses of a workflow.
function validBoard({
  board,
  mode,
  groupBy,
  groupFieldId,
}: Pick<
  Schemas['ProjectViewSettings'],
  'board' | 'mode' | 'groupBy' | 'groupFieldId'
>) {
  return (
    board === undefined ||
    (mode === 'board' &&
      groupFieldId === undefined &&
      (groupBy === undefined || groupBy.property === 'status'))
  )
}

type QuickFilter = Omit<Schemas['ViewQuickFilter'], 'filter'> & {
  filter: Filter
}
const quickFilter: z.ZodMiniType<QuickFilter> = z.strictObject({
  id,
  name: z.string().check(z.minLength(1), z.maxLength(60)),
  filter: recordFilter,
})
const quickFilters = z.array(quickFilter).check(
  z.maxLength(10),
  z.refine(
    (filters) =>
      distinct(filters.map((filter) => filter.id)) &&
      distinct(filters.map((filter) => filter.name)),
  ),
)
const settings = {
  name: z.string().check(z.minLength(1)),
  visibility: z.enum(['private', 'shared']),
  search: z.exactOptional(z.string()),
  statusId: z.exactOptional(id),
  assigneeId: z.exactOptional(id),
  groupFieldId: z.exactOptional(id),
  groupBy: z.exactOptional(recordGroupBy),
  columns: z.exactOptional(z.array(id)),
  schedule: z.exactOptional(schedule),
  board: z.exactOptional(board),
  filter: z.exactOptional(recordFilter),
  formulaSort: z.exactOptional(formulaSort),
  quickFilters: z.exactOptional(quickFilters),
}

type Projection = Omit<
  Schemas['ProjectViewSettings'],
  'accessMode' | 'schedule' | 'businessLineFilter'
> & { accessMode?: string; schedule?: Schedule }
const view = z
  .object({
    ...settings,
    id,
    revision: recordRevision,
    lifecycleRevision: z.exactOptional(recordRevision),
    typeId: z.exactOptional(id),
    mode: z.enum(['list', 'board', 'metrics', 'tree']),
    scope: z.exactOptional(z.enum(['condition', 'fixed'])),
    descending: z.boolean(),
    fieldSorts: z.exactOptional(fieldOrder),
    criteriaAudience: z.exactOptional(
      z.enum(['view_readers', 'project_administrators']),
    ),
    accessMode: z.exactOptional(displayKind),
    canEdit: z.boolean(),
    canQuery: z.boolean(),
    canDelete: z.boolean(),
    canReplaceCriteria: z.boolean(),
    canManageAccess: z.boolean(),
    stale: z.exactOptional(z.boolean()),
    // Lists with business lines are excluded. Only the presence matters here.
    businessLineFilter: z.exactOptional(z.object({})),
  })
  .check(
    z.refine(
      (item) =>
        (item.visibility === 'shared'
          ? item.accessMode !== undefined && item.criteriaAudience !== undefined
          : item.accessMode === undefined &&
            item.criteriaAudience === undefined) &&
        (item.typeId !== undefined ||
          (item.filter === undefined &&
            item.formulaSort === undefined &&
            item.scope !== 'fixed')) &&
        (item.mode !== 'list' || (item.schedule?.levels?.length ?? 0) === 0) &&
        (item.mode !== 'board' || item.schedule === undefined) &&
        validBoard(item) &&
        (item.formulaSort === undefined ||
          (item.fieldSorts?.length ?? 0) === 0) &&
        (item.groupBy === undefined || item.groupFieldId === undefined),
    ),
  ) satisfies z.ZodMiniType<Projection>
const views = z.object({
  items: z
    .array(view)
    .check(z.refine((items) => distinct(items.map((item) => item.id)))),
})

// Only typed lists and boards can be written here. Access and fixed membership are separate operations.
const writable = {
  ...settings,
  typeId: id,
  mode: z.enum(['list', 'board']),
  descending: z.exactOptional(z.boolean()),
  fieldSorts: z.exactOptional(fieldSorts),
}
type Fields<Value> = Omit<Value, 'schedule'> & { schedule?: Schedule }
function validList(input: Fields<Schemas['SavedViewWritableFields']>) {
  return (
    (input.fieldSorts === undefined || input.formulaSort === undefined) &&
    (input.groupBy === undefined || input.groupFieldId === undefined) &&
    (input.mode !== 'board' || input.schedule === undefined) &&
    validBoard(input) &&
    (input.schedule?.levels?.length ?? 0) === 0
  )
}
const create = z
  .strictObject(writable)
  .check(z.refine(validList)) satisfies z.ZodMiniType<
  Fields<Body<'createSavedView'>>
>
const edit = z
  .strictObject({
    ...writable,
    revision: recordRevision,
    replaceCriteria: z.exactOptional(z.boolean()),
  })
  .check(z.refine(validList)) satisfies z.ZodMiniType<
  Fields<Body<'updateSavedView'>>
>
type Input<Value> = { readonly [Key in keyof Value]: Input<Value[Key]> }

const path = '/open/v1/projects/{projectId}/views'
const one = path + '/{viewId}'
const revisions = { ...conflicts, stale_view_revision: 'diff' } as const
const registry: Registry = [
  ['listSavedViews', read(path)],
  ['getSavedView', read(one)],
  ['createSavedView', { ...send('POST', path, create), statuses: [201] }],
  [
    'updateSavedView',
    {
      ...send('PUT', one, edit),
      preconditions: ['viewRevision'],
      conflicts: revisions,
    },
  ],
  [
    'deleteSavedView',
    {
      ...remove(one),
      query: ['revision'],
      conflicts: revisions,
    },
  ],
]

function checkedView(value: unknown, viewId: string) {
  const item = view.parse(value)
  if (item.id !== viewId) throw new Error('VIEW_MISMATCH')
  return item
}

export function connectSavedViews(token: Token) {
  const request = createTransport(registry, token)
  return {
    listSavedViews: async (projectId: string, signal: Cancellation) => {
      const { value } = await request('listSavedViews', {
        params: { projectId },
        signal,
      })
      return views.parse(value).items
    },
    getSavedView: async (
      projectId: string,
      viewId: string,
      signal: Cancellation,
    ) => {
      const { value } = await request('getSavedView', {
        params: { projectId, viewId },
        signal,
      })
      return checkedView(value, viewId)
    },
    createSavedView: async (
      projectId: string,
      body: Input<z.output<typeof create>>,
    ) => {
      const { value } = await request('createSavedView', {
        params: { projectId },
        body,
      })
      return view.parse(value)
    },
    updateSavedView: async (
      projectId: string,
      viewId: string,
      body: Input<z.output<typeof edit>>,
    ) => {
      const { value } = await request('updateSavedView', {
        params: { projectId, viewId },
        body,
      })
      return checkedView(value, viewId)
    },
    deleteSavedView: async (
      projectId: string,
      viewId: string,
      lifecycleRevision: string,
    ) => {
      if (!recordRevision.safeParse(lifecycleRevision).success)
        throw new Error('TRANSPORT_PRECONDITION')
      await request('deleteSavedView', {
        params: { projectId, viewId },
        query: { revision: lifecycleRevision },
      })
      return undefined
    },
  }
}
