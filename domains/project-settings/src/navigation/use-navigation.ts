import { useAnswer, useKept, useRefresh, useRefreshOf } from '@aster/platform'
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
  return {
    answer,
    save: async (
      change: (entries: Entries) => Entries,
    ): Promise<Refusal | undefined> => {
      const now = kept.get()
      if (!now) return 'failed'
      const result = await api.saveNavigation(projectId, {
        ...now,
        entries: change(now.entries),
      })
      if (result === 'stale') await readAgain()
      if (typeof result === 'string') return result
      kept.change(() => result)
      // The project has a new version now. The draft builds on it, and the pages of the
      // project show the entries.
      await refresh()
      return undefined
    },
  }
}
export type SaveNavigation = ReturnType<typeof useNavigation>['save']
