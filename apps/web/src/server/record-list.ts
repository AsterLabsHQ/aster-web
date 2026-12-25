import { newKey } from '@aster/platform/browser'
import { connectRecordList } from '@aster/transport/record-list'
import type {
  RecordListApi,
  RecordQuestion,
  RecordRefusal,
} from '@aster/work-items'
import { settle, type Server } from './guard'
import { incomplete, recordRefusal } from './records'

// The reason of the server for one of several items.
function itemRefusal(code: string): RecordRefusal {
  if (incomplete.has(code)) return 'incomplete'
  switch (code) {
    case 'stale_revision':
      return 'stale'
    case 'record_archived':
    case 'not_found':
      return 'gone'
    case 'forbidden':
    case 'field_write_forbidden':
    case 'record_lifecycle_topology_authority_required':
      return 'forbidden'
    default:
      return 'invalid'
  }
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
      const { items, total, configRevision } = await guard(
        api.queryRecords(
          question.projectId,
          { ...recordQuery(question), ...window, includeTotal: true },
          signal,
        ),
      )
      if (total === undefined) throw new Error('RECORDS_TOTAL')
      return { items, total, configRevision }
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
      const [first = 'invalid', ...others] = answer.refused.map(itemRefusal)
      // What the list shows is old, which matters more than any other reason.
      return others.find((one) => one === 'stale' || one === 'gone') ?? first
    },
  }
}
