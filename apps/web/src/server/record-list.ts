import { newKey } from '@aster/platform/browser'
import { connectRecordList } from '@aster/transport/record-list'
import type {
  RecordListApi,
  RecordQuestion,
  RecordRefusal,
} from '@aster/work-items'
import { settle, type Server } from './guard'
import { itemRefusal, recordRefusal } from './records'

// The reason of the server for one of several items.
function batchRefusal(code: string): RecordRefusal {
  if (code === 'stale_revision' || code === 'stale_config_revision')
    return 'stale'
  return itemRefusal(code) ?? 'invalid'
}
// The answer in the words of the server.
function recordQuery({ typeId, search, filter, sorts }: RecordQuestion) {
  return {
    typeIds: [typeId],
    ...(search !== '' && { search }),
    ...(filter && { filter }),
    ...(sorts.length > 0 && { fieldSorts: sorts }),
  }
}

export function openRecordList({ token, guard }: Server): RecordListApi {
  const api = connectRecordList(token)
  const settled = settle(guard, recordRefusal)
  return {
    query: async (question, window, signal) => {
      const { projectId, typeId } = question
      const { items, total, configRevision } = await guard(
        api.queryRecords(
          projectId,
          { ...recordQuery(question), ...window, includeTotal: true },
          signal,
        ),
      )
      if (total === undefined) throw new Error('RECORDS_TOTAL')
      if (items.length === 0) return { items: [], total, configRevision }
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
            transition: allowed.transition === true,
          },
          writableFieldIds: grant.writableFieldIds,
        }
      })
      const moving = rows.flatMap(({ id, actions }) =>
        actions.transition ? [id] : [],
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
        total,
        configRevision,
        items: rows.map((row) => {
          if (!row.actions.transition)
            return { ...row, batchAllowed: false, targets: [] }
          const step = steps.get(row.id)
          if (!step || step.code !== undefined || step.status !== row.status)
            throw new Error('RECORDS_TARGETS')
          return {
            ...row,
            batchAllowed: step.batchAllowed,
            targets: step.targets,
          }
        }),
      }
    },
    locate: async (question, recordId, signal) => {
      const { position } = await guard(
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
    changeAll: async (projectId, configRevision, edits) => {
      const batch = { expectedConfigRevision: configRevision }
      const moved = edits.flatMap(({ recordId: id, revision, change }) =>
        change.status === undefined
          ? []
          : [{ id, revision, status: change.status }],
      )
      // The server moves items on their own, apart from all other changes.
      if (
        moved.length > 0 &&
        edits.some(
          ({ change: { status, ...rest } }) =>
            status === undefined || Object.keys(rest).length > 0,
        )
      )
        return 'invalid'
      const answer = await settled(
        moved.length > 0
          ? api.moveRecords(projectId, newKey(), { ...batch, items: moved })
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
      return others.find((one) => one === 'stale' || one === 'gone') ?? first
    },
  }
}
