import { useAnswer, useKept, useOnScreen, type Reading } from '@aster/platform'
import type { ApplicationsApi, Grant, GrantInput } from './api'
import { inventory } from './list'
import { granted } from './model'

function access(
  api: ApplicationsApi,
  id: string,
): Reading<readonly Grant[] | null> {
  return {
    kind: 'preview',
    name: ['organization', 'application-grants', id],
    staleTime: 0,
    read: (signal) => api.grants(id, signal),
  }
}

export function useGrants(api: ApplicationsApi, id: string) {
  return useAnswer({ ...access(api, id), select: (value) => value })
}

export function useProjects(api: ApplicationsApi, id: string) {
  const grants = useGrants(api, id)
  const kept = useKept(access(api, id))
  const apps = useKept(inventory(api))
  const here = useOnScreen()
  const projects = useAnswer({
    kind: 'preview',
    name: ['organization', 'projects'],
    staleTime: 0,
    read: api.projects,
    select: (value) => value,
  })

  async function save(projectId: string, input?: GrantInput) {
    const result = input
      ? await api.setGrant(id, projectId, input)
      : await api.removeGrant(id, projectId)
    if (!here()) return 'failed' as const
    if (typeof result === 'string') {
      if (result === 'forbidden') apps.change(() => null)
      else if (result === 'gone') void apps.refresh()
      else void kept.refresh()
      return result
    }
    kept.change((now) => now && granted(now, projectId, result))
    void kept.refresh()
    return undefined
  }
  return { grants, projects, save }
}

export type SaveGrant = ReturnType<typeof useProjects>['save']
