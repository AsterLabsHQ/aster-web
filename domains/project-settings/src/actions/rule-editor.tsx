import { useMessages } from '@aster/i18n/project-settings'
import { Checkbox, Description, FormGroup, Select } from '@aster/ui'
import type { Role } from '../api'
import { PartChoice } from '../part-choice'
import {
  goneRoles,
  withPeopleGrant,
  withRoles,
  withWho,
  type ActionChoice,
} from './form'
import {
  choicesFor,
  grantText,
  kindOfAction,
  peopleGrantsOf,
  takesRoles,
  whoOf,
  type PeopleGrant,
} from './kinds'

function GrantChoice({
  grant,
  checked,
  disabled,
  onToggle,
}: {
  readonly grant: PeopleGrant
  readonly checked: boolean
  readonly disabled: boolean
  readonly onToggle: (grant: PeopleGrant, checked: boolean) => void
}) {
  const t = useMessages()
  return (
    <Checkbox
      label={t(grantText(grant))}
      checked={checked}
      disabled={disabled}
      onCheckedChange={(next) => {
        onToggle(grant, next)
      }}
    />
  )
}

function keptText(
  applications: boolean,
  groups: boolean,
): 'actionKeptBoth' | 'actionKeptGroups' | 'actionKeptApps' | undefined {
  if (applications && groups) return 'actionKeptBoth'
  if (groups) return 'actionKeptGroups'
  return applications ? 'actionKeptApps' : undefined
}

// Who may perform one action on the items of a type.
export function RuleEditor({
  choice,
  roles,
  error,
  disabled,
  onChange,
}: {
  readonly choice: ActionChoice
  // Those that an item of the type has.
  readonly roles: readonly Pick<Role, 'id' | 'name'>[]
  readonly error: string | undefined
  readonly disabled: boolean
  readonly onChange: (choice: ActionChoice) => void
}) {
  const t = useMessages()
  const { action, who, people, roleIds, applications, groups } = choice
  const name = t(kindOfAction(action).name)
  const allowedPeople = peopleGrantsOf(action)
  const parts = [
    ...roles,
    ...goneRoles(choice, roles).map((id) => ({
      id,
      name: t('accessRoleGone'),
    })),
  ]
  const kept = keptText(applications, groups)
  function toggle(grant: PeopleGrant, enabled: boolean) {
    onChange(withPeopleGrant(choice, grant, enabled))
  }
  return (
    <div className="flex w-full min-w-0 flex-col gap-2">
      <Select
        label={name}
        disabled={disabled}
        options={choicesFor(action).map((option) => ({
          value: option.value,
          label: t(option.label),
        }))}
        value={who}
        onValueChange={(value) => {
          const next = whoOf(value)
          if (next !== undefined) onChange(withWho(choice, next))
        }}
      />
      {who === 'people' && (
        <FormGroup label={t('actionWho', { name })} error={error}>
          <div className="flex flex-wrap items-center gap-4">
            {allowedPeople.map((grant) => (
              <GrantChoice
                key={grant}
                grant={grant}
                checked={people.includes(grant)}
                disabled={disabled}
                onToggle={toggle}
              />
            ))}
          </div>
          {takesRoles(action) && (
            <PartChoice
              label={t('actionRoles', { name })}
              placeholder={t(
                parts.length === 0 ? 'actionRolesNone' : 'actionRolesPick',
              )}
              parts={parts}
              value={roleIds}
              disabled={disabled || parts.length === 0}
              onChange={(next) => {
                onChange(withRoles(choice, next))
              }}
            />
          )}
          {kept !== undefined && <Description>{t(kept)}</Description>}
        </FormGroup>
      )}
    </div>
  )
}
