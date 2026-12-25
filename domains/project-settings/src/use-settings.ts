import { useAnswer, useKept, useRefresh, useRefreshOf } from '@aster/platform'
import {
  settingsReading,
  type Decision,
  type Definition,
  type Draft,
  type Preview,
  type ProjectSettings,
  type ProjectSettingsApi,
  type Refusal,
} from './api'

// What a project tracks, and the only way to change it. Each change goes to the draft on
// the server at once, so nothing is lost when somebody leaves the page.
export function useProjectSettings(api: ProjectSettingsApi, projectId: string) {
  const reading = settingsReading(api, projectId)
  const answer = useAnswer({ ...reading, select: (settings) => settings })
  const kept = useKept(reading)
  const readAgain = useRefreshOf(reading)
  const refresh = useRefresh()
  // Somebody else was faster. The page shows what they did before the next try.
  async function heed<Result>(result: Result | Refusal) {
    if (result === 'stale') await readAgain()
    return result
  }
  async function store(
    step: (settings: ProjectSettings) => Promise<Draft | Refusal>,
  ): Promise<ProjectSettings | Refusal> {
    const settings = kept.get()
    if (!settings) return 'failed'
    const result = await heed(await step(settings))
    if (typeof result === 'string') return result
    const next = { ...settings, draft: result }
    kept.change(() => next)
    return next
  }
  return {
    answer,
    save: (change: (definition: Definition) => Definition) =>
      store((settings) =>
        api.save(projectId, settings, change(settings.draft.definition)),
      ),
    discard: () => store((settings) => api.discard(projectId, settings)),
    preview: async (upgrade: boolean): Promise<Preview | Refusal> => {
      const settings = await store((now) =>
        // The project went on since, though not with what it tracks. The same draft,
        // saved again, builds on the version of today.
        now.draft.projectRevision === now.projectRevision
          ? Promise.resolve(now.draft)
          : api.save(projectId, now, now.draft.definition),
      )
      if (typeof settings === 'string') return settings
      return heed(await api.preview(projectId, settings, upgrade))
    },
    publish: async (decision: Decision): Promise<Refusal | undefined> => {
      const settings = kept.get()
      if (!settings) return 'failed'
      const refused = await heed(
        await api.publish(projectId, settings, decision),
      )
      // Every page of the project shows its types and fields.
      if (refused === undefined) await refresh()
      return refused
    },
  }
}
export type SettingsActions = ReturnType<typeof useProjectSettings>
