import {
  useAnswer,
  useKept,
  useQueue,
  useRefresh,
  useRefreshOf,
} from '@aster/platform'
import {
  settingsReading,
  type Decision,
  type Edit,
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
  const enqueue = useQueue()
  // Somebody else was faster. The page shows what they did before the next try.
  async function heed<Result>(result: Result | Refusal) {
    if (result === 'stale') await readAgain()
    return result
  }
  async function store(
    settings: ProjectSettings,
    sent: Promise<Draft | Refusal>,
  ): Promise<ProjectSettings | Refusal> {
    const result = await heed(await sent)
    if (typeof result === 'string') return result
    const latest = kept.get() ?? settings
    // The page may know something newer than this answer.
    if (
      latest.draft.revision > result.revision ||
      latest.published.revision > settings.published.revision
    )
      return latest
    const next = {
      ...latest,
      projectRevision: Math.max(latest.projectRevision, result.projectRevision),
      draft: result,
    }
    kept.change(() => next)
    return next
  }
  return {
    answer,
    save: (change: Edit): Promise<ProjectSettings | Refusal | 'missing'> =>
      enqueue(async () => {
        const settings = kept.get()
        if (!settings) return 'failed'
        const next = change(settings.draft.definition)
        if (!next) return 'missing'
        return store(settings, api.save(projectId, settings, next))
      }),
    restore: (version: number): Promise<ProjectSettings | Refusal> =>
      enqueue(async () => {
        const settings = kept.get()
        if (!settings) return 'failed'
        return store(settings, api.restore(projectId, settings, version))
      }),
    preview: (upgrade: boolean): Promise<Preview | Refusal> =>
      enqueue(async () => {
        const now = kept.get()
        if (!now) return 'failed'
        // The project went on since, though not with what it tracks. The same draft,
        // saved again, builds on the version of today.
        const settings =
          now.draft.projectRevision === now.projectRevision
            ? now
            : await store(now, api.save(projectId, now, now.draft.definition))
        if (typeof settings === 'string') return settings
        return heed(await api.preview(projectId, settings, upgrade))
      }),
    publish: (decision: Decision): Promise<Refusal | undefined> =>
      enqueue(async () => {
        const settings = kept.get()
        if (!settings) return 'failed'
        const refused = await heed(
          await api.publish(projectId, settings, decision),
        )
        // Every page of the project shows its types and fields.
        if (refused === undefined) await refresh()
        return refused
      }),
  }
}
export type SettingsActions = ReturnType<typeof useProjectSettings>
