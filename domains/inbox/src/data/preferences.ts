import {
  useAnswer,
  useKept,
  useQueue,
  type CancellationSignal,
  type Reading,
} from '@aster/platform'

type Email = {
  readonly mode: 'off' | 'instant' | 'daily'
  readonly kinds: readonly string[]
  readonly timeZone: string
  readonly dailyHour: number
}
export type Preferences = {
  readonly revision: number
  readonly mutedKinds: readonly string[]
  readonly mutedProjectIds: readonly string[]
  readonly email: Email & { readonly address?: string }
}
export type PreferenceChange = {
  readonly mutedKinds?: readonly string[]
  readonly mutedProjectIds?: readonly string[]
  readonly email?: Partial<Email>
}
export type PreferenceRefusal = 'invalid' | 'forbidden' | 'conflict' | 'failed'

// A change outside email leaves the stored filter and schedule on the server.
export function replacement(base: Preferences, change: PreferenceChange) {
  const { mode, kinds, timeZone, dailyHour } = {
    ...base.email,
    ...change.email,
  }
  return {
    expectedRevision: base.revision,
    mutedKinds: [...(change.mutedKinds ?? base.mutedKinds)],
    mutedProjectIds: [...(change.mutedProjectIds ?? base.mutedProjectIds)],
    ...(change.email && {
      email: { mode, kinds: [...kinds], timeZone, dailyHour },
    }),
  }
}

export type PreferencesApi = {
  readonly read: (signal: CancellationSignal) => Promise<Preferences>
  readonly save: (
    body: ReturnType<typeof replacement>,
  ) => Promise<Preferences | PreferenceRefusal>
}

export function usePreferences(api: PreferencesApi) {
  const reading: Reading<Preferences> = {
    kind: 'detail',
    name: ['inbox', 'preferences'],
    staleTime: 0,
    read: api.read,
  }
  const answer = useAnswer({ ...reading, select: (value) => value })
  const kept = useKept(reading)
  const enqueue = useQueue()
  return {
    answer,
    save: (base: Preferences, change: PreferenceChange) =>
      enqueue(async () => {
        const result = await api.save(replacement(base, change))
        if (typeof result !== 'string')
          kept.change((current) =>
            current.revision === base.revision ? result : current,
          )
        // Reconcile concurrent edits without ever replaying a refused replacement.
        if (result === 'conflict') await kept.refresh()
        else void kept.refresh()
        return typeof result === 'string' ? result : undefined
      }),
  }
}
