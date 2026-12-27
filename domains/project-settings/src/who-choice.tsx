import { useMessages } from '@aster/i18n/project-settings'
import { useAnswer } from '@aster/platform'
import { Description, EmptyState, FormSkeleton } from '@aster/ui'
import { groupsReading, type ProjectSettingsApi, type Role } from './api'
import { groupChoices, groupLimit, type GroupSelection } from './groups'
import { PartChoice } from './part-choice'
import { roleChoices } from './roles/fitting'

export function useGroupDirectory(api: ProjectSettingsApi, projectId: string) {
  const answer = useAnswer({
    ...groupsReading(api, projectId),
    select: (value) => value,
  })
  if (answer.state !== 'ready') return answer
  return answer.value === null
    ? { state: 'forbidden' as const }
    : { state: 'ready' as const, value: answer.value }
}
export type Directory = ReturnType<typeof useGroupDirectory>

// Each dialog reads the directory once, however many rules it contains.
export function GroupStatus({ directory }: { readonly directory: Directory }) {
  const t = useMessages()
  if (directory.state === 'loading')
    return <FormSkeleton single label={t('placesLoading')} />
  if (directory.state === 'forbidden')
    return (
      <EmptyState alert icon="CircleAlert" title={t('definitionForbidden')} />
    )
  if (directory.state === 'failed')
    return (
      <EmptyState
        level={2}
        icon="CircleAlert"
        title={t('ruleGroupsFailed')}
        action={{ label: t('drawerRetry'), onClick: directory.onRetry }}
      />
    )
  return null
}

type RoleChoice = {
  readonly label: string
  readonly placeholder: string
  readonly available: readonly Pick<Role, 'id' | 'name'>[]
  readonly value: readonly string[]
  readonly onChange: (ids: readonly string[]) => void
}

// A role and a group are alternative grants. Some rules accept groups alone.
export function WhoChoice({
  directory,
  label,
  placeholder,
  roles,
  groups,
  disabled,
  error,
  onChange,
}: {
  readonly directory: Directory
  readonly label: string
  readonly placeholder?: string
  readonly roles?: RoleChoice | undefined
  readonly groups: GroupSelection
  readonly disabled: boolean
  readonly error?: string | undefined
  readonly onChange: (groups: GroupSelection) => void
}) {
  const t = useMessages()
  const parts =
    roles && roleChoices(roles.available, roles.value, t('accessRoleGone'))
  const choices =
    directory.state === 'ready' &&
    groupChoices(directory.value, groups.ids, {
      removed: t('ruleGroupRemoved'),
      inactive: (name) => t('ruleGroupInactive', { name }),
      space: (name) => t('ruleGroupSpace', { name }),
      organization: (name) => t('ruleGroupOrganization', { name }),
    })
  return (
    <>
      {roles && parts && (
        <PartChoice
          label={roles.label}
          placeholder={
            parts.length === 0 ? t('actionRolesNone') : roles.placeholder
          }
          parts={parts}
          value={roles.value}
          disabled={disabled || parts.length === 0}
          onChange={roles.onChange}
        />
      )}
      {choices !== false && (
        <PartChoice
          label={label}
          placeholder={
            choices.length === 0
              ? t('ruleGroupsNone')
              : (placeholder ?? t('ruleGroupsEmpty'))
          }
          parts={choices}
          value={groups.ids}
          disabled={disabled || choices.length === 0}
          error={error}
          onChange={(ids) => {
            onChange({ ...groups, ids })
          }}
        />
      )}
      {groups.ids.length >= groupLimit && (
        <Description>{t('ruleGroupsLimit', { most: groupLimit })}</Description>
      )}
    </>
  )
}
