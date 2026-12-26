import type { CancellationSignal } from '@aster/platform'
import type { ArchiveApi } from '@aster/spaces/recycle-bin'
import { HttpError } from '@aster/transport'
import { connectPeople } from '@aster/transport/people'
import { connectLifecycle } from '@aster/transport/records'
import { settle, type Server } from './guard'
import { restoreRefusal } from './records'

export function openArchive({ token, guard }: Server): ArchiveApi {
  const api = connectLifecycle(token)
  const people = connectPeople(token)
  const settled = settle(guard, restoreRefusal)

  async function archive(
    projectId: string,
    cursor: string | undefined,
    signal: CancellationSignal,
  ) {
    const page = await guard(api.listArchivedRecords(projectId, cursor, signal))
    const ids = new Set(page.items.map((item) => item.id))
    if (ids.size !== page.items.length) throw new Error('ARCHIVE_IDS')
    const items = page.items.map((item) => ({
      id: item.id,
      title: item.title,
      displayCode: item.displayCode,
      typeId: item.typeId,
      at: item.archivedAt,
      revision: item.revision,
    }))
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
