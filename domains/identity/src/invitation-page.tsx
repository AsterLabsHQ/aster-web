import { useMessages } from '@aster/i18n'
import {
  Button,
  CredentialField,
  EntryForm,
  EntryPage,
  Spinner,
} from '@aster/ui'
import { useState } from 'react'
import { passwordFault, type PasswordFault } from './password'
import { useSubmit, type EntryFailure } from './use-submit'

export type Invitation = {
  readonly organization: string
  readonly name: string
  readonly login: string
}

export type InvitationPageProps = {
  // `gone`: used, replaced or expired. `failed`: no usable answer.
  readonly invitation: Invitation | 'loading' | 'gone' | 'failed'
  readonly onRetry: () => void
  readonly onOpenSignIn: () => void
  // `rejected` means that the invitation stopped working in the meantime.
  readonly onSetPassword: (
    password: string,
  ) => Promise<EntryFailure | undefined>
}

function PasswordForm({
  invitation: { organization, name, login },
  onSetPassword,
  onGone,
}: Pick<InvitationPageProps, 'onSetPassword'> & {
  invitation: Invitation
  onGone: () => void
}) {
  const t = useMessages()
  const [password, setPassword] = useState('')
  const [checked, setChecked] = useState(false)
  const [focus, setFocus] = useState({})
  const { busy, failure, submit } = useSubmit()
  const fault = passwordFault(password)

  async function send() {
    setChecked(true)
    if (fault !== undefined) {
      setFocus({})
      return
    }
    const refused = await submit(() => onSetPassword(password))
    if (refused === 'rejected') onGone()
    else if (refused !== undefined) setFocus({})
  }
  function faultText(kind: PasswordFault) {
    switch (kind) {
      case 'short':
        return t('passwordShort')
      case 'long':
        return t('passwordLong')
    }
  }
  return (
    <EntryPage
      title={t('invitationTitle', { name })}
      detail={t('invitationDetail', { organization })}
    >
      <EntryForm
        submitLabel={t('invitationSubmit')}
        busyLabel={busy ? t('invitationBusy') : undefined}
        error={
          failure === undefined || failure === 'rejected'
            ? undefined
            : t(failure === 'limited' ? 'signInLimited' : 'invitationNotSaved')
        }
        onSubmit={() => {
          void send()
        }}
      >
        <CredentialField kind="login" label={t('signInLogin')} value={login} />
        <CredentialField
          kind="newPassword"
          label={t('passwordNew')}
          value={password}
          onChange={setPassword}
          reveal={{ show: t('passwordShow'), hide: t('passwordHide') }}
          hint={t('passwordRule')}
          error={checked && fault !== undefined ? faultText(fault) : undefined}
          focusRequest={focus}
        />
      </EntryForm>
    </EntryPage>
  )
}

export function InvitationPage({
  invitation,
  onRetry,
  onOpenSignIn,
  onSetPassword,
}: InvitationPageProps) {
  const t = useMessages()
  const [used, setUsed] = useState(false)
  if (used || invitation === 'gone')
    return (
      <EntryPage title={t('invitationGone')} detail={t('invitationGoneDetail')}>
        <Button size="lg" onClick={onOpenSignIn}>
          {t('invitationSignIn')}
        </Button>
      </EntryPage>
    )
  if (invitation === 'failed')
    return (
      <EntryPage
        title={t('invitationFailed')}
        detail={t('invitationFailedDetail')}
      >
        <Button size="lg" onClick={onRetry}>
          {t('drawerRetry')}
        </Button>
      </EntryPage>
    )
  if (invitation === 'loading')
    return (
      <EntryPage title={t('brand')}>
        <Spinner label={t('invitationOpening')} />
      </EntryPage>
    )
  return (
    <PasswordForm
      invitation={invitation}
      onSetPassword={onSetPassword}
      onGone={() => {
        setUsed(true)
      }}
    />
  )
}
