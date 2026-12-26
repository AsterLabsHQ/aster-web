import { copyLink, newKey } from '@aster/platform/browser'
import { HttpError } from '@aster/transport'
import { connectPeople } from '@aster/transport/people'
import { connectLifecycle, connectRecords } from '@aster/transport/records'
import type {
  ItemApi,
  LifecycleRefusal,
  RecordRefusal,
  RecordsApi,
} from '@aster/work-items'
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

export function restoreRefusal(error: unknown) {
  if (!(error instanceof HttpError)) return 'failed'
  switch (error.code) {
    case 'record_unarchive_blocked':
      return 'unarchiveBlocked'
    case 'record_restore_blocked':
      return 'restoreBlocked'
    case 'stale_revision':
      return 'stale'
    case 'record_not_found':
      return 'gone'
    case 'project_admin_required':
    case 'record_action_forbidden':
      return 'forbidden'
    default:
      if (error.status === 404) return 'gone'
      return error.status === 403 ? 'forbidden' : 'failed'
  }
}

export function lifecycleRefusal(error: unknown): LifecycleRefusal {
  if (error instanceof HttpError) {
    switch (error.code) {
      case 'record_has_active_children':
        return 'children'
      case 'record_has_active_successor':
        return 'successor'
      case 'record_already_completed':
        return 'completed'
      case 'record_termination_blocked':
        return 'terminationBlocked'
      case 'record_archive_blocked':
        return 'archiveBlocked'
      case 'record_delete_blocked':
        return 'deleteBlocked'
      case 'record_frozen':
        return 'frozen'
      case 'record_terminated':
        return 'terminated'
      case 'record_archived':
        return 'archived'
    }
    if (error.status === 400) return 'invalid'
  }
  return restoreRefusal(error)
}

export function openEdits({
  token,
  guard,
}: Server): Pick<
  RecordsApi,
  'members' | 'readStep' | 'readCreateForm' | 'create' | 'change' | 'newKey'
> {
  const api = connectRecords(token)
  const people = connectPeople(token)
  const settled = settle(guard, recordRefusal)
  return {
    readStep: (place, signal) => orNull(guard(api.readRecord(place, signal))),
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
    change: (place, revision, change) =>
      settled(api.changeRecord(place, { ...change, revision })),
    newKey,
  }
}

export function openRecords(server: Server): ItemApi {
  const { token, guard } = server
  const edits = openEdits(server)
  const api = connectRecords(token)
  const commands = connectLifecycle(token)
  const settled = settle(guard, recordRefusal)
  const run = settle(guard, lifecycleRefusal)
  return {
    ...edits,
    read: (place, signal) =>
      orNull(
        guard(
          Promise.all([
            orNull(api.readRecord(place, signal)),
            api.readRecordForm(place, signal),
          ]).then(async ([record, form]) => {
            // A member can see an archived form even though only active
            // items have a record at this address.
            if (record === null)
              return {
                archived: true as const,
                revision: form.recordRevision,
                lifecycleActions: form.lifecycleActions,
              }
            const members = await edits.members(place.projectId, signal)
            const {
              fields,
              canAssignRoles,
              detailLayout,
              followed,
              followerCount,
              lifecycleActions,
            } = form
            return {
              record,
              followed,
              followerCount,
              lifecycleActions,
              fields,
              canAssignRoles,
              members,
              ...(detailLayout && { layout: detailLayout.tabs }),
            }
          }),
        ),
      ),
    copyLink,
    archive: (place, input) => run(commands.archiveRecord(place, input)),
    unarchive: (place, input) => run(commands.restoreRecord(place, input)),
    freeze: (place, input) => run(commands.freezeRecord(place, input)),
    unfreeze: (place, input) => run(commands.unfreezeRecord(place, input)),
    terminate: (place, input) => run(commands.terminateRecord(place, input)),
    resume: (place, input) => run(commands.resumeRecord(place, input)),
    delete: (place, revision) => run(commands.deleteRecord(place, revision)),
    tombstone: async ({ projectId, recordId }, signal) => {
      const page = await guard(
        commands.listRecordRecycleBin(projectId, undefined, signal, 100),
      )
      return page.items.find(({ id }) => id === recordId) ?? null
    },
    recover: (place, revision) =>
      run(commands.restoreRecordFromRecycleBin(place, { revision })),
    follow: (place, followed) =>
      run(
        followed
          ? commands.followWorkItem(place)
          : commands.unfollowWorkItem(place),
      ),
    followers: (place, cursor, signal) =>
      guard(commands.listRecordFollowers(place, cursor, signal)),
    reasons: async (projectId, typeId, signal) => {
      const { types } = await guard(
        commands.getProjectRecordSchema(projectId, signal),
      )
      const type = types.find(({ id }) => id === typeId)
      if (!type) throw new Error('RECORD_TYPE_MISSING')
      return type.terminationReasons ?? []
    },
    listHistory: (place, cursor, signal) =>
      guard(api.listHistory(place, cursor, signal)),
    listComments: (place, parent, cursor, signal) =>
      guard(api.listComments(place, parent, cursor, signal)),
    addComment: (place, key, { text, mentions }, parent) =>
      settled(
        api.addComment(place, key, {
          body: text,
          mentionMemberIds: [...mentions],
          ...(parent !== undefined && { parentCommentId: parent }),
        }),
      ),
    correctComment: (place, { id, revision }, { text, mentions }) =>
      settled(
        api.correctComment(
          { ...place, commentId: id },
          { body: text, mentionMemberIds: [...mentions], revision },
        ),
      ),
    deleteComment: (place, { id, revision }) =>
      settled(api.deleteComment({ ...place, commentId: id }, revision)),
    react: (place, commentId, key, on) => {
      const target = { ...place, commentId, key }
      return settled(on ? api.addReaction(target) : api.removeReaction(target))
    },
  }
}
