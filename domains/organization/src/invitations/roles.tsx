import { useMessages } from '@aster/i18n/invitations'
import { Description, SearchSelect, Select } from '@aster/ui'
import type { Grant } from './api'
import { grantId, selectedGrants } from './model'
import type { grantChoices } from './places'
import { roleName } from './texts'

function options(grant: Grant): readonly Grant[] {
  if ('spaceId' in grant)
    return [
      { ...grant, role: 'member' },
      { ...grant, role: 'admin' },
    ]
  return [
    { ...grant, role: 'viewer' },
    { ...grant, role: 'editor' },
    { ...grant, role: 'admin' },
  ]
}

export function Roles({
  choices,
  grants,
  onChange,
  disabled,
  error,
  focus,
}: {
  readonly choices: ReturnType<typeof grantChoices>
  readonly grants: readonly Grant[]
  readonly onChange: (next: readonly Grant[]) => void
  readonly disabled: boolean
  readonly error: string | undefined
  readonly focus: object | undefined
}) {
  const t = useMessages()
  const { choice, available, missing } = choices
  const retained = grants.filter(missing)
  function roleField(grant: Grant) {
    const roles = options(grant)
    return (
      <Select
        key={grantId(grant)}
        label={t('inviteRole', { name: choice(grant).label })}
        value={grant.role}
        disabled={disabled}
        options={roles.map((entry) => ({
          value: entry.role,
          label: roleName(t, entry),
        }))}
        onValueChange={(role) => {
          const next = roles.find((entry) => entry.role === role)
          if (next) onChange(grants.map((old) => (old === grant ? next : old)))
        }}
      />
    )
  }
  return (
    <>
      <SearchSelect
        multiple
        allowClear
        label={t('invitePlaces')}
        placeholder={t('inviteNoRoles')}
        items={[...available, ...retained].map(choice)}
        value={grants.map(choice)}
        disabled={disabled}
        onValueChange={(selected) => {
          onChange(selectedGrants(selected, grants, available))
        }}
        labels={{
          search: t('inviteSearchPlaces'),
          empty: t('gridNoMatches'),
          searching: t('gridSearching'),
          failed: t('searchFailed'),
          clear: t('gridClearSelection'),
          overflowText: (count) => t('gridMore', { count }),
          overflowLabel: (count) => t('gridMoreLabel', { count }),
        }}
        error={error}
        focusRequest={focus}
      />
      <Description>{t('inviteRolesHint')}</Description>
      {grants.map(roleField)}
    </>
  )
}
