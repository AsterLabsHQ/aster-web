import { useAnswer, useKept, useQueue, useRefresh } from '@aster/platform'
import {
  navigationReading,
  type Navigation,
  type ProjectSettingsApi,
  type Refusal,
} from '../api'
import type { Entries } from './edit'

// Whoever changed the project may have published other types too.
export async function afterSave(
  result: Navigation | Refusal,
  change: (update: (current: Navigation) => Navigation) => void,
  refresh: () => Promise<void>,
) {
  if (typeof result === 'string') {
    if (result === 'stale') await refresh()
    return result
  }
  change((current) => (current.revision > result.revision ? current : result))
  await refresh()
  return undefined
}

// The navigation of a project. A change applies to everybody at once.
export function useNavigation(api: ProjectSettingsApi, projectId: string) {
  const reading = navigationReading(api, projectId)
  const answer = useAnswer({ ...reading, select: ({ entries }) => entries })
  const kept = useKept(reading)
  const refresh = useRefresh()
  const enqueue = useQueue()
  return {
    answer,
    save: (
      change: (entries: Entries) => Entries | undefined,
    ): Promise<Refusal | 'missing' | undefined> =>
      enqueue(async () => {
        const now = kept.get()
        if (!now) return 'failed'
        const entries = change(now.entries)
        if (!entries) return 'missing'
        const result = await api.saveNavigation(projectId, {
          ...now,
          entries,
        })
        return afterSave(result, kept.change, refresh)
      }),
  }
}
export type SaveNavigation = ReturnType<typeof useNavigation>['save']
