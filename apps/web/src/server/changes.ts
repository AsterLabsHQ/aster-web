import { HttpError } from '@aster/transport'
import { connectChanges } from '@aster/transport/changes'
import type { ChangesApi } from '@aster/work-items'
import { settle, type Server } from './guard'

export function openChanges({ token, guard }: Server): ChangesApi {
  const api = connectChanges(token)
  const settled = settle(guard, (error) => {
    if (!(error instanceof HttpError)) return 'failed'
    switch (error.status) {
      // The cursor is too old.
      case 410:
        return 'expired'
      case 403:
      case 404:
        return 'gone'
      default:
        return 'failed'
    }
  })
  return {
    changes: (projectId, { cursor, ids }, signal) =>
      settled(
        api.listRecordChanges(
          projectId,
          {
            ...(cursor !== undefined && { cursor }),
            ...(ids.length > 0 && { recordIds: [...ids] }),
          },
          signal,
        ),
      ),
  }
}
