import { useMessages } from '@aster/i18n/project-settings'
import { Checkbox, Description, FormGroup, Select } from '@aster/ui'
import type { Role } from '../api'
import { WhoChoice, type Directory } from '../who-choice'
import { withPeopleGrant, withRoles, withWho, type ActionChoice } from './form'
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

// Who may perform one action on the items of a type.
export function RuleEditor({
  choice,
  directory,
  roles,
  error,
  disabled,
  onChange,
}: {
  readonly choice: ActionChoice
  readonly directory: Directory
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
          <WhoChoice
            directory={directory}
            label={t('actionGroups', { name })}
            roles={
              takesRoles(action)
                ? {
                    label: t('actionRoles', { name }),
                    placeholder: t('actionRolesPick'),
                    available: roles,
                    value: roleIds,
                    onChange: (next) => {
                      onChange(withRoles(choice, next))
                    },
                  }
                : undefined
            }
            groups={groups}
            disabled={disabled}
            onChange={(next) => {
              onChange({ ...choice, groups: next })
            }}
          />
          {applications && <Description>{t('actionKeptApps')}</Description>}
        </FormGroup>
      )}
      {who !== 'people' && groups.initial.length > 0 && (
        <Description>{t('actionClearsGroups')}</Description>
      )}
    </div>
  )
}
