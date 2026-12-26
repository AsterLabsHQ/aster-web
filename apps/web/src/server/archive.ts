import type { CancellationSignal } from '@aster/platform'
import type { ArchiveApi } from '@aster/spaces/recycle-bin'
import { HttpError } from '@aster/transport'
import { connectPeople } from '@aster/transport/people'
import { connectRecordList } from '@aster/transport/record-list'
import { connectLifecycle } from '@aster/transport/records'
import { settle, type Server } from './guard'
import { restoreRefusal } from './records'

export function openArchive({ token, guard }: Server): ArchiveApi {
  const api = connectLifecycle(token)
  const list = connectRecordList(token)
  const people = connectPeople(token)
  const settled = settle(guard, restoreRefusal)

  // The archive has a time but no actor. Read the events for one page together.
  async function archivedBy(
    projectId: string,
    times: ReadonlyMap<string, string>,
    signal: CancellationSignal,
  ) {
    const ids = [...times.keys()]
    const actors = new Map<string, string>()
    let cursor: string | undefined
    do {
      const page = await guard(
        api.queryArchiveHistory(projectId, ids, cursor, signal),
      )
      for (const { recordId, type, data, actor } of page.items) {
        // An earlier archive of the same item can have a different author.
        if (
          type === 'work_item.archived' &&
          typeof data.archivedAt === 'string' &&
          times.get(recordId) === data.archivedAt
        )
          actors.set(recordId, actor.name)
      }
      cursor = page.nextCursor
    } while (cursor !== undefined && actors.size < ids.length)
    return actors
  }

  async function archive(
    projectId: string,
    cursor: string | undefined,
    signal: CancellationSignal,
  ) {
    const page = await guard(api.listArchivedRecords(projectId, cursor, signal))
    if (page.items.length === 0) return { ...page, items: [] }
    const times = new Map(page.items.map((item) => [item.id, item.archivedAt]))
    if (times.size !== page.items.length) throw new Error('ARCHIVE_IDS')
    const [rights, actors] = await Promise.all([
      guard(list.listRecordCapabilities(projectId, [...times.keys()], signal)),
      archivedBy(projectId, times, signal),
    ])
    const items = page.items.flatMap((item, index) => {
      const grant = rights.items.at(index)
      // Visibility can change between the two calls.
      if (grant?.code === 'record_not_found') return []
      if (!grant || grant.code !== undefined)
        throw new Error('ARCHIVE_CAPABILITIES')
      return [
        {
          id: item.id,
          title: item.title,
          displayCode: item.displayCode,
          typeId: item.typeId,
          at: item.archivedAt,
          actor: actors.get(item.id),
          revision: item.revision,
          canRestore: grant.actions.includes('unarchive'),
        },
      ]
    })
    return { ...page, items }
  }

  async function deleted(
    projectId: string,
    cursor: string | undefined,
    signal: CancellationSignal,
  ) {
    const page = await guard(
      api.listRecordRecycleBin(projectId, cursor, signal),
    )
    const members = page.items.some(
      (item) => item.deletedByMemberId !== undefined,
    )
      ? await guard(people.listMembers(projectId, signal))
      : []
    const names = new Map(members.map((member) => [member.id, member.name]))
    const items = page.items.map((item) => ({
      id: item.id,
      title: item.title,
      typeId: item.typeId,
      displayCode: item.displayCode,
      at: item.deletedAt,
      actor:
        item.deletedByMemberId === undefined
          ? undefined
          : names.get(item.deletedByMemberId),
      revision: item.revision,
      // Administrators may recover all entries. Editors get only their grants.
      canRestore: true,
    }))
    return { ...page, items }
  }

  return {
    list: async (projectId, tab, cursor, signal) => {
      const read = tab === 'archived' ? archive : deleted
      try {
        return await read(projectId, cursor, signal)
      } catch (error) {
        if (
          error instanceof HttpError &&
          (error.status === 403 || error.status === 404)
        )
          return null
        throw error
      }
    },
    restore: (projectId, tab, { id, revision }) => {
      const place = { projectId, recordId: id }
      return tab === 'archived'
        ? settled(api.restoreRecord(place, { revision }))
        : settled(api.restoreRecordFromRecycleBin(place, { revision }))
    },
  }
}
