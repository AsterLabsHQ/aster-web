import { useLocale } from '@aster/i18n'
import { useMessages, type Message } from '@aster/i18n/applications'
import { Checkbox, FormGroup } from '@aster/ui'
import type { Scope } from './data/api'

const wording: Record<Scope, { short: Message; sentence: Message }> = {
  'projects:read': {
    short: 'appProjectsRead',
    sentence: 'appProjectsReadDetail',
  },
  'work_items:read': { short: 'appItemsRead', sentence: 'appItemsReadDetail' },
  'work_items:write': {
    short: 'appItemsWrite',
    sentence: 'appItemsWriteDetail',
  },
  'events:read': { short: 'appEventsRead', sentence: 'appEventsReadDetail' },
  'events:manage': {
    short: 'appEventsManage',
    sentence: 'appEventsManageDetail',
  },
}

function scopeGroups(allowed: readonly Scope[] | undefined) {
  const groups: readonly { name: Message; choices: readonly Scope[] }[] = [
    {
      name: 'appReadAccess',
      choices: ['projects:read', 'work_items:read', 'events:read'],
    },
    { name: 'appWriteAccess', choices: ['work_items:write', 'events:manage'] },
  ]

  return groups
    .map(({ name, choices }) => ({
      name,
      offered: choices.filter((scope) => !allowed || allowed.includes(scope)),
    }))
    .filter(({ offered }) => offered.length > 0)
}

export function useScopeSummary() {
  const t = useMessages()
  const list = new Intl.ListFormat(useLocale(), { type: 'unit' })
  return (scopes: readonly Scope[]) =>
    list.format(scopes.map((scope) => t(wording[scope].short)))
}

export function Scopes({
  value,
  allowed,
  disabled,
  error,
  onChange,
}: {
  readonly value: readonly Scope[]
  readonly allowed: readonly Scope[] | undefined
  readonly disabled: boolean
  readonly error: string | undefined
  readonly onChange: (next: readonly Scope[]) => void
}) {
  const t = useMessages()
  return (
    <FormGroup label={t('appPermissions')} error={error}>
      {scopeGroups(allowed).map(({ name, offered }) => (
        <FormGroup key={name} label={t(name)}>
          {offered.map((scope) => (
            <Checkbox
              key={scope}
              disabled={disabled}
              label={t(wording[scope].sentence)}
              checked={value.includes(scope)}
              onCheckedChange={(checked) => {
                onChange(
                  checked
                    ? [...value, scope]
                    : value.filter((item) => item !== scope),
                )
              }}
            />
          ))}
        </FormGroup>
      ))}
    </FormGroup>
  )
}
