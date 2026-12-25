import { useMessages } from '@aster/i18n/web'
import { reload } from '@aster/platform/browser'
import {
  AccountMenu,
  MenuCheckboxItem,
  MenuItem,
  MenuSeparator,
  useToast,
  type AccountMenuProps,
} from '@aster/ui'
import { useState } from 'react'
import type { Access } from './composition'
import type { Look } from './look'

const bringPassword = async () =>
  (await import('./password')).ChangePasswordDialog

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

export type AccountProps = {
  person: {
    readonly memberId: string
    readonly name: string
    readonly tenantAdmin: boolean
  }
  look: Look
  onLookChange: (look: Look) => void
  onChangePassword: Access['changePassword']
  onSignOut: Access['signOut']
}

// The menu of the member at the end of the rail.
export function Account({
  person,
  look,
  onLookChange,
  onChangePassword,
  onSignOut,
}: AccountProps) {
  const t = useMessages()
  const { show } = useToast()
  const [avatar] = useState<NonNullable<AccountMenuProps['triggerRef']>>({
    current: null,
  })
  const [password, setPassword] = useState<{
    ChangePasswordDialog: Awaited<ReturnType<typeof bringPassword>>
    open: boolean
  }>()
  function changePassword() {
    bringPassword().then(
      (ChangePasswordDialog) => {
        setPassword({ ChangePasswordDialog, open: true })
      },
      () => {
        show({
          id: 'password',
          tone: 'destructive',
          title: t('passwordChangeLoadFailed'),
          action: { label: t('reload'), onSelect: reload },
        })
      },
    )
  }
  function confirmPassword() {
    show({
      id: 'password',
      tone: 'success',
      title: t('passwordChangeDone'),
      detail: t('passwordChangeDoneDetail'),
    })
  }
  function closePassword() {
    setPassword((current) => current && { ...current, open: false })
  }
  // Nothing that somebody typed stays in memory.
  function forgetPassword() {
    setPassword(undefined)
  }
  function signOut() {
    void requestSignOut(onSignOut, show, t('signOutFailed'), t('drawerRetry'))
  }
  return (
    <>
      <AccountMenu
        name={person.name}
        memberId={person.memberId}
        triggerRef={avatar}
      >
        <MenuCheckboxItem
          checked={look.theme === 'dark'}
          onCheckedChange={(dark) => {
            onLookChange({ ...look, theme: dark ? 'dark' : 'light' })
          }}
        >
          {t('dark')}
        </MenuCheckboxItem>
        <MenuCheckboxItem
          checked={look.density === 'compact'}
          onCheckedChange={(compact) => {
            onLookChange({
              ...look,
              density: compact ? 'compact' : 'comfortable',
            })
          }}
        >
          {t('compact')}
        </MenuCheckboxItem>
        <MenuSeparator />
        <MenuItem icon="Pencil" onSelect={changePassword}>
          {t('passwordChangeTitle')}
        </MenuItem>
        <MenuItem icon="LogOut" onSelect={signOut}>
          {t('signOut')}
        </MenuItem>
      </AccountMenu>
      {password && (
        <password.ChangePasswordDialog
          open={password.open}
          returnFocus={avatar}
          onSubmit={onChangePassword}
          onChanged={confirmPassword}
          onClose={closePassword}
          onClosed={forgetPassword}
        />
      )}
    </>
  )
}
