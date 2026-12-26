import { useMessages } from '@aster/i18n/web'
import { useOnScreen } from '@aster/platform'
import { reload } from '@aster/platform/browser'
import { useToast, type FormDialogProps } from '@aster/ui'
import { useState } from 'react'
import { useFrame } from './surroundings'

const bringPassword = async () =>
  (await import('./password')).ChangePasswordDialog
type Target = NonNullable<FormDialogProps['returnFocus']>

export function usePassword() {
  const t = useMessages()
  const { show } = useToast()
  const { login, changePassword } = useFrame()
  const here = useOnScreen()
  const [password, setPassword] = useState<{
    Dialog: Awaited<ReturnType<typeof bringPassword>>
    open: boolean
    target: Target
    refresh: () => void
  }>()
  function openPassword(target: Target, refresh: () => void) {
    bringPassword().then(
      (Dialog) => {
        if (here()) setPassword({ Dialog, open: true, target, refresh })
      },
      () => {
        if (here())
          show({
            id: 'password',
            tone: 'destructive',
            title: t('passwordChangeLoadFailed'),
            action: { label: t('reload'), onSelect: reload },
          })
      },
    )
  }
  function changed() {
    if (!here()) return
    password?.refresh()
    show({
      id: 'password',
      tone: 'success',
      title: t('passwordChangeDone'),
      detail: t('passwordChangeDoneDetail'),
    })
  }
  const Dialog = password?.Dialog
  const dialog = Dialog && changePassword && (
    <Dialog
      open={password.open}
      login={login}
      returnFocus={password.target}
      onSubmit={changePassword}
      onChanged={changed}
      onClose={() => {
        setPassword({ ...password, open: false })
      }}
      onClosed={() => {
        setPassword(undefined)
      }}
    />
  )
  return { openPassword: changePassword && openPassword, dialog }
}
