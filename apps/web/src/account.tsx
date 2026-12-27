import { useMessages } from '@aster/i18n/web'
import type { Principal } from '@aster/platform'
import {
  AccountMenu,
  MenuCheckboxItem,
  MenuItem,
  MenuSeparator,
  useToast,
} from '@aster/ui'
import type { Access } from './composition'
import { useLookChoices } from './look'

async function requestSignOut(
  onSignOut: Access['signOut'],
  show: ReturnType<typeof useToast>['show'],
  title: string,
  retryLabel: string,
) {
  if (await onSignOut()) return
  show({
    id: 'sign-out',
    tone: 'destructive',
    title,
    action: {
      label: retryLabel,
      onSelect: () => {
        void requestSignOut(onSignOut, show, title, retryLabel)
      },
    },
  })
}

type AccountProps = {
  person: Principal
  onSettings: () => void
  onOrganization: () => void
  onSignOut: Access['signOut']
}

// The menu of the member at the end of the rail.
export function Account({
  person,
  onSettings,
  onOrganization,
  onSignOut,
}: AccountProps) {
  const t = useMessages()
  const { show } = useToast()
  const choices = useLookChoices()
  function signOut() {
    void requestSignOut(onSignOut, show, t('signOutFailed'), t('drawerRetry'))
  }
  return (
    <AccountMenu name={person.name} memberId={person.memberId}>
      {choices.map(({ name, checked, change }) => (
        <MenuCheckboxItem key={name} checked={checked} onCheckedChange={change}>
          {t(name)}
        </MenuCheckboxItem>
      ))}
      <MenuSeparator />
      <MenuItem icon="Settings" onSelect={onSettings}>
        {t('personalSettings')}
      </MenuItem>
      {person.tenantAdmin && (
        <MenuItem icon="Building2" onSelect={onOrganization}>
          {t('organizationSettings')}
        </MenuItem>
      )}
      <MenuItem icon="LogOut" onSelect={signOut}>
        {t('signOut')}
      </MenuItem>
    </AccountMenu>
  )
}
