import { newKey } from '@aster/platform/browser'
import { HttpError } from '@aster/transport'
import { connectPeople } from '@aster/transport/people'
import { connectRecords } from '@aster/transport/records'
import type { RecordRefusal, RecordsApi } from '@aster/work-items'
import { orNull, settle, type Server } from './guard'

const incomplete = new Set([
  'required_field',
  'transition_required_field',
  'detail_form_required_field',
  'create_form_required_field',
  'create_form_required_role',
  'business_line_required',
])
export function itemRefusal(code: string): RecordRefusal | undefined {
  if (incomplete.has(code)) return 'incomplete'
  switch (code) {
    case 'record_archived':
    case 'record_not_found':
    case 'not_found':
      return 'gone'
    case 'forbidden':
    case 'field_write_forbidden':
    case 'record_action_forbidden':
    case 'record_frozen':
    case 'record_terminated':
    case 'record_lifecycle_topology_authority_required':
      return 'forbidden'
    default:
      return undefined
  }
}
export function recordRefusal(error: unknown): RecordRefusal {
  if (!(error instanceof HttpError))
    // The contract does not allow it, so it was not even sent.
    return error instanceof Error && error.message === 'TRANSPORT_BODY'
      ? 'invalid'
      : 'failed'
  if (error.recovery === 'diff') return 'stale'
  const refusal = itemRefusal(error.code)
  if (refusal !== undefined) return refusal
  switch (error.status) {
    case 400:
      return 'invalid'
    case 403:
      return 'forbidden'
    case 404:
      return 'gone'
    default:
      return 'failed'
  }
}

export function openRecords({ token, guard }: Server): RecordsApi {
  const api = connectRecords(token)
  const people = connectPeople(token)
  const settled = settle(guard, recordRefusal)
  return {
    members: (projectId, signal) =>
      guard(people.listMembers(projectId, signal)),
    readCreateForm: (projectId, typeId, signal) =>
      guard(api.readCreateForm({ projectId, typeId }, signal)),
    create: (projectId, key, { typeId, configRevision, title, change }) =>
      settled(
        api.createRecord(projectId, key, {
          typeId,
          expectedConfigRevision: configRevision,
          title,
          ...change,
        }),
      ),
    read: (place, signal) =>
      orNull(
        guard(
          Promise.all([
            api.readRecord(place, signal),
            api.readRecordForm(place, signal),
            people.listMembers(place.projectId, signal),
          ]).then(
            ([record, { fields, canAssignRoles, detailLayout }, members]) => ({
              record,
              fields,
              canAssignRoles,
              members,
              ...(detailLayout && { layout: detailLayout.tabs }),
            }),
          ),
        ),
      ),
    change: (place, revision, change) =>
      settled(api.changeRecord(place, { ...change, revision })),
    listHistory: (place, cursor, signal) =>
      guard(api.listHistory(place, cursor, signal)),
    listComments: (place, cursor, signal) =>
      guard(api.listComments(place, cursor, signal)),
    newKey,
    addComment: (place, key, { text, mentions }) =>
      settled(
        api.addComment(place, key, {
          body: text,
          mentionMemberIds: [...mentions],
        }),
      ),
    correctComment: (place, { id, revision }, { text, mentions }) =>
      settled(
        api.correctComment(
          { ...place, commentId: id },
          { body: text, mentionMemberIds: [...mentions], revision },
        ),
      ),
  }
}
