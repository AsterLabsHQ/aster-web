import { useMessages } from '@aster/i18n/identity'
import { CredentialField, FormDialog, type FormDialogProps } from '@aster/ui'
import { useState } from 'react'
import { passwordFault } from './password'
import { useSubmit } from './use-submit'

export type PasswordChange = {
  readonly currentPassword: string
  readonly newPassword: string
}

// Personal accounts change their password in the account center.
export type PasswordRefusal = 'rejected' | 'limited' | 'none' | 'failed'

export type ChangePasswordDialogProps = {
  readonly login?: string | undefined
  readonly onClose: () => void
  readonly onChanged: () => void
  readonly onSubmit: (
    change: PasswordChange,
  ) => Promise<PasswordRefusal | undefined>
} & Pick<FormDialogProps, 'open' | 'onClosed' | 'returnFocus'>

export function ChangePasswordDialog({
  open,
  login,
  onClose,
  onClosed,
  onChanged,
  onSubmit,
  returnFocus,
}: ChangePasswordDialogProps) {
  const t = useMessages()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [checked, setChecked] = useState(false)
  const [focus, setFocus] = useState<{ readonly field: 'current' | 'next' }>()
  const { busy, failure, submit, clear } = useSubmit<PasswordRefusal>()

  const nextFault = passwordFault(next)
  const currentError =
    failure === 'rejected'
      ? t('passwordChangeRejected')
      : !checked
        ? undefined
        : current === ''
          ? t('passwordChangeCurrentRequired')
          : undefined
  const nextError = !checked
    ? undefined
    : nextFault === 'short'
      ? t('passwordShort')
      : nextFault === 'long'
        ? t('passwordLong')
        : current !== '' && next === current
          ? t('passwordChangeSame')
          : undefined

  function refusalText(reason: Exclude<PasswordRefusal, 'rejected'>) {
    switch (reason) {
      case 'limited':
        return t('signInLimited')
      case 'none':
        return t('passwordChangeNone')
      case 'failed':
        return t('passwordChangeFailed')
    }
  }

  async function send() {
    if (busy) return
    setChecked(true)
    if (current === '' || nextFault !== undefined || next === current) {
      clear()
      setFocus({ field: current === '' ? 'current' : 'next' })
      return
    }
    const refused = await submit(() =>
      onSubmit({ currentPassword: current, newPassword: next }),
    )
    if (refused === undefined) {
      onChanged()
      onClose()
      return
    }
    // The server has the word now, until the next try.
    setChecked(false)
    if (refused === 'rejected') setFocus({ field: 'current' })
  }

  return (
    <FormDialog
      open={open}
      onOpenChange={onClose}
      onClosed={onClosed}
      returnFocus={returnFocus}
      title={t('passwordChangeTitle')}
      description={t('passwordChangeDetail')}
      submitLabel={t('passwordChangeTitle')}
      cancelLabel={t('stepCancel')}
      pending={busy ? t('passwordChangeBusy') : undefined}
      error={
        failure !== undefined && failure !== 'rejected'
          ? refusalText(failure)
          : undefined
      }
      onSubmit={() => {
        void send()
      }}
    >
      {/* Password managers only take the login from a text field. */}
      {login !== undefined && (
        <input
          type="text"
          name="username"
          autoComplete="username"
          value={login}
          readOnly
          hidden
        />
      )}
      <CredentialField
        kind="password"
        label={t('passwordChangeCurrent')}
        value={current}
        onChange={(value) => {
          setCurrent(value)
          if (failure === 'rejected') clear()
        }}
        reveal={{ show: t('passwordShow'), hide: t('passwordHide') }}
        error={currentError}
        focusRequest={focus?.field === 'current' ? focus : undefined}
      />
      <CredentialField
        kind="newPassword"
        label={t('passwordNew')}
        value={next}
        onChange={setNext}
        reveal={{ show: t('passwordShow'), hide: t('passwordHide') }}
        hint={t('passwordRule')}
        error={nextError}
        focusRequest={focus?.field === 'next' ? focus : undefined}
      />
    </FormDialog>
  )
}
