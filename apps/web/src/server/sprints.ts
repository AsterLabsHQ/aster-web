import { HttpError } from '@aster/transport'
import { connectRecords } from '@aster/transport/records'
import { connectSprints } from '@aster/transport/sprints'
import { sprintRefusal, type SprintsApi } from '@aster/work-items/sprints'
import { settle, type Server } from './guard'

export function openSprints({ token, guard }: Server): SprintsApi {
  const api = connectSprints(token)
  const records = connectRecords(token)
  const settled = settle(guard, (error) =>
    error instanceof HttpError
      ? sprintRefusal(error.status, error.code)
      : 'failed',
  )
  return {
    list: (projectId, cursor, signal) =>
      guard(
        api.listSprints(
          projectId,
          { ...(cursor !== undefined && { cursor }) },
          signal,
        ),
      ),
    report: async (place, signal) => {
      try {
        return await guard(api.readReport(place, signal))
      } catch (error) {
        // Another item has the address of a sprint only when somebody wrote it by hand.
        if (
          error instanceof HttpError &&
          (error.status === 404 || error.code === 'record_is_not_sprint')
        )
          return null
        throw error
      }
    },
    leaving: async ({ projectId, recordId }, signal) => {
      // The revision comes first: a change after it is refused instead of going unseen.
      const { revision, typeId } = await guard(
        records.readRecord({ projectId, recordId }, signal),
      )
      const [{ incomplete }, ...pages] = await guard(
        Promise.all([
          api.readReport({ projectId, recordId }, signal),
          api.listSprints(projectId, { typeId, state: 'active' }, signal),
          api.listSprints(projectId, { typeId, state: 'planned' }, signal),
        ]),
      )
      return {
        revision,
        unfinished: incomplete.itemCount,
        targets: pages
          .flatMap(({ items }) => items)
          .filter(({ id }) => id !== recordId),
      }
    },
    moveUnfinished: (place, revision, targetSprintId) =>
      settled(
        (async () => {
          const moved = new Set<string>()
          const skipped = new Set<string>()
          // The server takes a part at a time and says how many are left.
          for (let next: string | undefined = revision; next !== undefined;) {
            const answer = await api.moveItems(place, {
              revision: next,
              ...(targetSprintId !== undefined && { targetSprintId }),
            })
            for (const id of answer.moved) moved.add(id)
            for (const { id } of answer.skipped) skipped.add(id)
            next =
              answer.remaining !== undefined && answer.moved.length > 0
                ? answer.revision
                : undefined
          }
          return { moved: moved.size, skipped: skipped.size }
        })(),
      ),
  }
}
