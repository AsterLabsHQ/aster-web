import {
  useAnswer,
  useKept,
  useQueue,
  useRefresh,
  useRefreshOf,
} from '@aster/platform'
import {
  navigationReading,
  type ProjectSettingsApi,
  type Refusal,
} from '../api'
import type { Entries } from './edit'

// The navigation of a project. A change applies to everybody at once.
export function useNavigation(api: ProjectSettingsApi, projectId: string) {
  const reading = navigationReading(api, projectId)
  const answer = useAnswer({ ...reading, select: ({ entries }) => entries })
  const kept = useKept(reading)
  const readAgain = useRefreshOf(reading)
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
        if (result === 'stale') await readAgain()
        if (typeof result === 'string') return result
        kept.change((current) =>
          current.revision > result.revision ? current : result,
        )
        // The project has a new version now. The draft builds on it, and the pages of the
        // project show the entries.
        await refresh()
        return undefined
      }),
  }
}
export type SaveNavigation = ReturnType<typeof useNavigation>['save']
