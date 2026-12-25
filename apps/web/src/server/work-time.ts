import { newKey } from '@aster/platform/browser'
import { HttpError } from '@aster/transport'
import { connectWorkTime } from '@aster/transport/work-time'
import { workTimeRefusal, type WorkTimeApi } from '@aster/work-items/work-time'
import { settle, type Server } from './guard'

export function openWorkTime({ token, guard }: Server): WorkTimeApi {
  const api = connectWorkTime(token)
  const settled = settle(guard, (error) =>
    error instanceof HttpError
      ? workTimeRefusal(error.status, error.code)
      : 'failed',
  )
  return {
    summary: async (place, signal) => {
      try {
        return await guard(
          api.workTimeSummary(place, { groupBy: 'member' }, signal),
        )
      } catch (error) {
        if (error instanceof HttpError && error.status === 403) return null
        throw error
      }
    },
    list: (place, cursor, signal) =>
      guard(
        api.listWorkTimeEntries(
          place,
          { limit: 20, ...(cursor !== undefined && { cursor }) },
          signal,
        ),
      ),
    create: (place, key, entry) =>
      settled(api.createWorkTimeEntry(place, key, entry)),
    update: (place, entryId, entry) =>
      settled(api.updateWorkTimeEntry({ ...place, entryId }, entry)),
    voidEntry: (place, entryId, revision) =>
      settled(api.voidWorkTimeEntry({ ...place, entryId }, revision)),
    newKey,
  }
}
