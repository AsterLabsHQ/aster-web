import { useMessages } from '@aster/i18n/space-settings'
import { RadioGroup } from '@aster/ui'
import type { RequestedRole } from '../data/access'
import { roleText } from '../members/texts'
import { roles } from './model'

export function RoleChoice({
  grant,
  value,
  onChange,
  busy,
}: {
  readonly grant?: boolean
  readonly value: RequestedRole
  readonly onChange: (role: RequestedRole) => void
  readonly busy: boolean
}) {
  const t = useMessages()
  function choice(option: RequestedRole) {
    const text = roleText(t, 'project', option)
    return {
      value: option,
      label: text.label,
      ...(grant !== true && { description: text.description }),
    }
  }
  return (
    <RadioGroup
      label={t(grant === true ? 'accessGrant' : 'memberRole')}
      options={roles.map(choice)}
      value={value}
      disabled={busy}
      onValueChange={onChange}
    />
  )
}
