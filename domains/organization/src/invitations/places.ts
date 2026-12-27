import { useAnswer } from '@aster/platform'
import type { Choice } from '@aster/ui'
import type { Grant, InvitationsApi, Places } from './api'
import { grantId } from './model'
import type { Translate } from './texts'

export function useInvitationPlaces(api: InvitationsApi) {
  return useAnswer({
    kind: 'preview',
    name: ['organization', 'invitation-places'],
    staleTime: 60_000,
    read: api.places,
    select: (value) => value,
  })
}

export function grantChoices(t: Translate, places: Places) {
  const spaces = new Map(places.spaces.map(({ id, name }) => [id, name]))
  const names = new Map<string, string>()
  const available: Grant[] = []
  for (const { id, name, role } of places.spaces) {
    const grant = { spaceId: id, role: 'member' } as const
    names.set(grantId(grant), t('inviteSpace', { name }))
    if (role === 'admin') available.push(grant)
  }
  for (const { id, name, spaceId } of places.projects) {
    const grant = { projectId: id, role: 'viewer' } as const
    const space = spaces.get(spaceId)
    names.set(
      grantId(grant),
      space === undefined
        ? t('inviteProject', { name })
        : t('inviteProjectInSpace', { space, name }),
    )
    available.push(grant)
  }
  function choice(grant: Grant): Choice {
    const id = grantId(grant)
    return {
      id,
      kind: 'option',
      label: names.get(id) ?? t('inviteUnavailable'),
    }
  }
  const allowed = new Set(available.map(grantId))
  return {
    available,
    choice,
    missing: (grant: Grant) => !allowed.has(grantId(grant)),
  }
}
