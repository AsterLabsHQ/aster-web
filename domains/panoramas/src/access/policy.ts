import type { useMessages } from '@aster/i18n/panoramas'
import type { Choice } from '@aster/ui'
import type { Access, Role, Roster } from '../data/api'

type T = ReturnType<typeof useMessages>
type Grant = { readonly id: string; readonly role: Role }
export type Recipient = 'members' | 'groups'
export type Draft = {
  readonly mode: Access['mode']
  readonly revision: string
  readonly members: readonly Grant[]
  readonly groups: readonly Grant[]
}
export const sections = ['members', 'groups'] as const
export const initialRole = 'viewer'
export const roles = [initialRole, 'collaborator'] as const
export const modes = ['space', 'restricted'] as const

export function openAccess(access: Access): Draft {
  return {
    mode: access.mode,
    revision: access.revision,
    members: access.grants.map(({ memberId, role }) => ({
      id: memberId,
      role,
    })),
    groups: access.groupGrants.map(({ groupId, role }) => ({
      id: groupId,
      role,
    })),
  }
}
export function grants(draft: Draft, section: Recipient) {
  return section === 'members' ? draft.members : draft.groups
}
export function change(
  draft: Draft,
  section: Recipient,
  id: string,
  role: Role | undefined,
): Draft {
  const rows = grants(draft, section)
  const next =
    role === undefined
      ? rows.filter((one) => one.id !== id)
      : rows.some((one) => one.id === id)
        ? rows.map((one) => (one.id === id ? { id, role } : one))
        : [...rows, { id, role }]
  return section === 'members'
    ? { ...draft, members: next }
    : { ...draft, groups: next }
}
export function input(draft: Draft, current: Access): Access | undefined {
  if (
    current.revision !== draft.revision ||
    draft.members.length + draft.groups.length > 200
  )
    return undefined
  return {
    mode: draft.mode,
    revision: draft.revision,
    grants: draft.members.map(({ id, role }) => ({ memberId: id, role })),
    groupGrants: draft.groups.map(({ id, role }) => ({ groupId: id, role })),
  }
}

function groupLabel(t: T, group: Roster['groups'][number]) {
  return t(
    group.spaceId === undefined ? 'panoOrganizationGroup' : 'panoSpaceGroup',
    { name: group.name },
  )
}
export function recipientName(
  t: T,
  roster: Roster,
  section: Recipient,
  id: string,
) {
  if (section === 'members') {
    const member = roster.members.find((one) => one.id === id)
    if (!member) return t('panoFormerMember')
    return member.disabled
      ? t('panoInactive', { name: member.name })
      : member.name
  }
  const group = roster.groups.find((one) => one.id === id)
  if (!group) return t('panoFormerGroup')
  const name = groupLabel(t, group)
  return group.active ? name : t('panoInactive', { name })
}
export function available(
  t: T,
  roster: Roster,
  section: Recipient,
  selected: readonly Grant[],
): Choice[] {
  const assigned = new Set(selected.map((one) => one.id))
  if (section === 'members')
    return roster.members
      .filter((one) => !one.disabled && !assigned.has(one.id))
      .map(({ id, name, kind }) => ({
        id,
        label: name,
        kind: 'person',
        agent: kind === 'agent',
      }))
  return roster.groups
    .filter((group) => group.active && !assigned.has(group.id))
    .map((group) => ({
      kind: 'option',
      id: group.id,
      label: groupLabel(t, group),
    }))
}
export function modeName(t: T, mode: Access['mode']) {
  return t(mode === 'space' ? 'panoEveryone' : 'panoRestricted')
}
export function roleName(t: T, role: Role) {
  return t(role === 'viewer' ? 'panoViewer' : 'panoCollaborator')
}
export function summary(t: T, roster: Roster, policy: Access) {
  const draft = openAccess(policy)
  return [
    modeName(t, policy.mode),
    ...sections.flatMap((section) =>
      grants(draft, section).map(({ id, role }) =>
        t('panoGrantSummary', {
          name: recipientName(t, roster, section, id),
          role: roleName(t, role),
        }),
      ),
    ),
  ].join(' · ')
}
