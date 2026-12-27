import { copyLink, pause } from '@aster/platform/browser'
import { connectLifecycle, connectRecords } from '@aster/transport/records'
import type { ItemApi } from '@aster/work-items'
import { openChanges } from './changes'
import { openFiles } from './files'
import { orNull, settle, type Server } from './guard'
import {
  copyRefusal,
  moveRefusal,
  typeRefusal,
  lifecycleRefusal,
  openEdits,
  recordRefusal,
} from './records'

export function openItem(server: Server): ItemApi {
  const { token, guard } = server
  const edits = openEdits(server)
  const api = connectRecords(token)
  const commands = connectLifecycle(token)
  const settled = settle(guard, recordRefusal)
  const duplicate = settle(guard, copyRefusal)
  const move = settle(guard, moveRefusal)
  const migrate = settle(guard, typeRefusal)
  const run = settle(guard, lifecycleRefusal)
  return {
    ...edits,
    ...openChanges(server),
    read: (place, signal) =>
      orNull(
        guard(
          Promise.all([
            api.readRecord(place, signal),
            api.readRecordForm(place, signal),
            edits.members(place.projectId, signal),
          ]).then(async ([record, form, members]) => {
            const {
              fields,
              conditionValues,
              canAssignRoles,
              detailLayout,
              followed,
              followerCount,
              lifecycleActions,
            } = form
            // Status IDs can repeat in different workflows of the same type.
            const { workflowId, typeId } = record
            const publishedWorkflow =
              workflowId !== undefined && record.workflow
                ? (
                    await commands.getProjectRecordSchema(
                      place.projectId,
                      signal,
                    )
                  ).types
                    .find(({ id }) => id === typeId)
                    ?.workflows.find(({ id }) => id === workflowId)
                : undefined
            return {
              record: { ...record, statusColor: record.statusColor ?? null },
              ...(workflowId !== undefined &&
                publishedWorkflow && {
                  publishedWorkflow: {
                    id: workflowId,
                    statuses: publishedWorkflow.statuses,
                  },
                }),
              followed,
              followerCount,
              lifecycleActions,
              fields,
              canAssignRoles,
              members,
              ...(conditionValues && { conditionValues }),
              ...(detailLayout && { layout: detailLayout.tabs }),
            }
          }),
        ),
      ),
    copyLink,
    duplicate: (place, key, input) =>
      duplicate(api.copyRecord(place, key, input)),
    previewType: async (place, input, signal) => {
      // While somebody writes, only the last text needs an answer.
      if (input.values) await pause(250, signal)
      return migrate(api.previewRecordTypeChange(place, input, signal))
    },
    changeType: (place, input) => migrate(api.changeRecordType(place, input)),
    moveTypes: (projectId, signal) =>
      move(
        commands
          .getProjectRecordSchema(projectId, signal)
          .then(({ types }) =>
            types
              .filter(({ disabled }) => disabled !== true)
              .map(({ id, name }) => ({ id, name })),
          ),
      ),
    previewMove: (place, input, signal) =>
      move(api.previewRecordMove(place, input, signal)),
    move: (place, key, input) => move(api.moveRecord(place, key, input)),
    files: openFiles(server),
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
    addComment: (place, key, { text, mentions, files }, parent) =>
      settled(
        api.addComment(place, key, {
          body: text,
          mentionMemberIds: [...mentions],
          ...(parent !== undefined && { parentCommentId: parent }),
          ...(files.length > 0 && { fileIds: files.map(({ id }) => id) }),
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
