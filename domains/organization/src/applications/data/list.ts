import { useAnswer, useKept, useOnScreen, type Reading } from '@aster/platform'
import { installed, installFrom, listing, revoked, type Listing } from './model'
import type { Application, ApplicationRefusal, ApplicationsApi } from './api'

export function inventory(api: ApplicationsApi): Reading<Listing | null> {
  return {
    kind: 'preview',
    name: ['organization', 'applications'],
    staleTime: 0,
    read: async (signal) => {
      const [definitions, installations] = await Promise.all([
        api.definitions(signal),
        api.installations(signal),
      ])
      return definitions && installations
        ? listing(definitions, installations)
        : null
    },
  }
}

export function useApplications(api: ApplicationsApi) {
  const read = inventory(api)
  const answer = useAnswer({ ...read, select: (value) => value })
  const kept = useKept(read)
  const here = useOnScreen()
  function refused(reason: ApplicationRefusal) {
    if (reason === 'forbidden') kept.change(() => null)
    if (reason === 'gone' || reason === 'installed' || reason === 'failed')
      void kept.refresh()
  }
  function remember(app: Application) {
    kept.change((now) => now && { ...now, waiting: [...now.waiting, app] })
  }
  async function install(
    plan: Parameters<typeof installFrom>[1],
    registered: (app: Application) => void,
  ) {
    const result = await installFrom(
      api,
      plan,
      (app) => {
        remember(app)
        registered(app)
      },
      here,
    )
    if (!here()) return 'failed' as const
    if (typeof result === 'string') refused(result)
    else {
      // Only installation metadata can go into a query.
      const { installation } = result
      kept.change((now) => now && installed(now, installation))
      void kept.refresh()
    }
    return result
  }
  async function rotate(id: string) {
    const result = await api.rotate(id)
    if (!here()) return 'failed' as const
    if (typeof result === 'string') refused(result)
    else void kept.refresh()
    return result
  }
  async function uninstall(id: string) {
    const result = await api.uninstall(id)
    if (!here()) return 'failed' as const
    if (result) refused(result)
    else {
      kept.change((now) => now && revoked(now, id))
      void kept.refresh()
    }
    return result
  }
  return { answer, actions: { install, rotate, uninstall, copy: api.copy } }
}

export type Actions = ReturnType<typeof useApplications>['actions']
