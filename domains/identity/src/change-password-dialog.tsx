import { useMessages } from '@aster/i18n'
import { CredentialField, FormDialog, type FormDialogProps } from '@aster/ui'
import { useState } from 'react'
import { passwordFault } from './password'
import { useSubmit } from './use-submit'

export type PasswordChange = {
  readonly currentPassword: string
  readonly newPassword: string
}

// `none`: password changes are not managed here. `signInAgain`: fresh sign-in required.
export type PasswordRefusal =
  'rejected' | 'limited' | 'none' | 'signInAgain' | 'failed'

export type ChangePasswordDialogProps = {
  readonly open: boolean
  readonly onClose: () => void
  readonly onChanged: () => void
  readonly onSubmit: (
    change: PasswordChange,
  ) => Promise<PasswordRefusal | undefined>
} & Pick<FormDialogProps, 'returnFocus'>

export function ChangePasswordDialog({
  open,
  onClose,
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

  function reset() {
    setCurrent('')
    setNext('')
    setChecked(false)
    setFocus(undefined)
    clear()
  }

  // Clear secrets immediately even if the caller closes the dialog directly.
  if (
    !open &&
    !busy &&
    (current !== '' || next !== '' || checked || failure !== undefined)
  )
    reset()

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
      case 'signInAgain':
        return t('passwordChangeSignInAgain')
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
      reset()
      onChanged()
      onClose()
      return
    }
    if (refused === 'rejected') setFocus({ field: 'current' })
  }

  return (
    <FormDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !busy) {
          reset()
          onClose()
        }
      }}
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
