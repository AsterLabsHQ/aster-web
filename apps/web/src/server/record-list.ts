import { newKey } from '@aster/platform/browser'
import { HttpError } from '@aster/transport'
import { connectRecordList, type RecordSet } from '@aster/transport/record-list'
import type {
  RecordListApi,
  RecordQuestion,
  RecordRefusal,
} from '@aster/work-items'
import { settle, type Server } from './guard'
import { itemRefusal, recordRefusal } from './records'

// The reason of the server for one of several items.
function batchRefusal(code: string): RecordRefusal | 'placement' {
  if (code === 'stale_record_placement') return 'placement'
  if (code === 'stale_revision' || code === 'stale_config_revision')
    return 'stale'
  return itemRefusal(code) ?? 'invalid'
}
// The answer in the words of the server.
export function recordSet({
  typeId,
  search,
  filter,
  sorts,
  viewId,
  quickFilterIds,
  formulaSort,
  sort,
}: Omit<RecordQuestion, 'projectId' | 'fieldIds'>): RecordSet {
  return {
    typeIds: [typeId],
    ...(viewId !== undefined && { viewId }),
    ...(quickFilterIds !== undefined && { quickFilterIds }),
    ...(formulaSort !== undefined && { formulaSort }),
    ...(sort !== undefined && { sort }),
    ...(search !== '' && { search }),
    ...(filter && { filter }),
    ...(sorts.length > 0 && { fieldSorts: sorts }),
  }
}

function recordQuery(question: RecordQuestion) {
  const { fieldIds } = question
  return { ...recordSet(question), ...(fieldIds !== undefined && { fieldIds }) }
}

export function openRecordList({ token, guard }: Server): RecordListApi {
  const api = connectRecordList(token)
  const settled = settle(guard, (error) =>
    error instanceof HttpError &&
    error.recovery === 'rebuild' &&
    error.code === 'stale_record_placement'
      ? ('placement' as const)
      : recordRefusal(error),
  )
  async function read<Value>(
    question: RecordQuestion,
    request: Promise<Value>,
  ) {
    try {
      return await guard(request)
    } catch (error) {
      if (question.viewId !== undefined && error instanceof HttpError) {
        if (error.status === 403 || error.status === 404)
          throw new Error('VIEW_UNAVAILABLE')
        if (
          error.status === 400 &&
          error.code === 'view_quick_filter_not_found'
        )
          throw new Error('VIEW_QUICK_FILTER_GONE')
      }
      throw error
    }
  }
  return {
    group: (question, { groupBy, swimlaneBy }, signal) => {
      const query = recordSet(question)
      return read(
        question,
        api.groupRecords(
          question.projectId,
          { query, groupBy, ...(swimlaneBy && { swimlaneBy }) },
          signal,
        ),
      )
    },
    query: async (question, { offset, limit, forBoard }, signal) => {
      const { projectId, typeId } = question
      const { items, total, configRevision, viewRevision } = await read(
        question,
        api.queryRecords(
          projectId,
          {
            ...recordQuery(question),
            offset,
            limit,
            includeTotal: true,
          },
          signal,
        ),
      )
      if (total === undefined) throw new Error('RECORDS_TOTAL')
      const page = {
        total,
        configRevision,
        ...(viewRevision !== undefined && { viewRevision }),
      }
      if (items.length === 0) return { items: [], ...page }
      const rights = await guard(
        api.listRecordCapabilities(
          projectId,
          items.map(({ id }) => id),
          signal,
        ),
      )
      // The query, permissions and pinned transition targets must describe one window.
      if (rights.configRevision !== configRevision)
        throw new Error('RECORDS_CONFIGURATION')
      const rows = items.map((row, index) => {
        const grant = rights.items.at(index)
        if (row.typeId !== typeId || !grant || grant.code !== undefined)
          throw new Error('RECORDS_CAPABILITIES')
        const allowed: Partial<Record<(typeof grant.actions)[number], true>> =
          Object.fromEntries(
            grant.actions.map((action) => [action, true] as const),
          )
        return {
          ...row,
          actions: {
            update: allowed.update === true,
            batchUpdate: allowed.batchUpdate === true,
            ...(allowed.archive && { archive: true }),
            ...(allowed.delete && { delete: true }),
            transition: allowed.transition === true,
          },
          writableFieldIds: grant.writableFieldIds,
        }
      })
      const moving = rows.flatMap(({ id, actions }) =>
        forBoard === true || actions.transition || actions.batchUpdate
          ? [id]
          : [],
      )
      const groups = await Promise.all(
        Array.from({ length: Math.ceil(moving.length / 50) }, (_, index) =>
          guard(
            api.listRecordTransitionTargets(
              projectId,
              moving.slice(index * 50, (index + 1) * 50),
              signal,
            ),
          ),
        ),
      )
      if (groups.some((group) => group.configRevision !== configRevision))
        throw new Error('RECORDS_CONFIGURATION')
      const steps = new Map(
        groups.flatMap((group) =>
          group.items.map((step) => [step.id, step] as const),
        ),
      )
      return {
        ...page,
        items: rows.map((row) => {
          const step = steps.get(row.id)
          if (!step && !row.actions.transition && forBoard !== true)
            return { ...row, batchAllowed: false, targets: [] }
          if (!step || step.status !== row.status)
            throw new Error('RECORDS_TARGETS')
          if (
            step.code === 'record_uses_node_flow' ||
            step.nodeTargets !== undefined
          )
            return {
              ...row,
              hasNodeFlow: true,
              batchAllowed: step.batchAllowed,
              ...(step.nodeTargets && { nodeTargets: step.nodeTargets }),
              targets: [],
            }
          if (!row.actions.transition)
            return { ...row, batchAllowed: false, targets: [] }
          if (step.code !== undefined) throw new Error('RECORDS_TARGETS')
          return {
            ...row,
            batchAllowed: step.batchAllowed,
            targets: step.targets,
          }
        }),
      }
    },
    locate: async (question, recordId, signal) => {
      const { position } = await read(
        question,
        api.queryRecords(
          question.projectId,
          {
            ...recordQuery(question),
            limit: 1,
            includeTotal: false,
            positionOf: recordId,
          },
          signal,
        ),
      )
      return position ?? null
    },
    rank: (projectId, recordIds, placement) =>
      settled(api.rankRecords(projectId, { recordIds, placement })),
    changeAll: async (
      projectId,
      configRevision,
      edits,
      placement,
      archiveIds,
    ) => {
      const batch = { expectedConfigRevision: configRevision }
      const moved = edits.flatMap(({ recordId: id, revision, change }) =>
        change.status === undefined
          ? []
          : [
              {
                id,
                revision,
                status: change.status,
                ...(change.transitionValues && {
                  transitionValues: change.transitionValues,
                }),
              },
            ],
      )
      // The server moves items on their own, apart from all other changes.
      if (
        moved.length === 0
          ? placement !== undefined || (archiveIds?.length ?? 0) > 0
          : edits.some(({ change }) => {
              const { status, transitionValues: _, ...rest } = change
              return status === undefined || Object.keys(rest).length > 0
            })
      )
        return 'invalid'
      const answer = await settled(
        moved.length > 0
          ? api.moveRecords(
              projectId,
              newKey(),
              {
                ...batch,
                items: moved,
                ...(placement && { placement }),
              },
              archiveIds,
            )
          : api.changeRecords(projectId, newKey(), {
              ...batch,
              items: edits.map(({ recordId: id, revision, change }) => {
                const { status: _, ...rest } = change
                return { id, revision, ...rest }
              }),
            }),
      )
      if (typeof answer === 'string') return answer
      if (answer.changed) return answer.changed
      const [first = 'invalid', ...others] = answer.refused.map(batchRefusal)
      // What the list shows is old, which matters more than any other reason.
      return (
        others.find(
          (one) => one === 'placement' || one === 'stale' || one === 'gone',
        ) ?? first
      )
    },
  }
}
