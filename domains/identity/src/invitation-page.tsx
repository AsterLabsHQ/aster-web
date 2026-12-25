import { useMessages } from '@aster/i18n/identity'
import {
  Button,
  CredentialField,
  EntryForm,
  EntryPage,
  Spinner,
} from '@aster/ui'
import { useState } from 'react'
import { passwordFault, type PasswordFault } from './password'
import { useSubmit } from './use-submit'

export type Invitation = {
  readonly organization: string
  readonly name: string
  readonly login: string
}

// `gone`: used, replaced or expired. `failed`: no usable answer.
export type InvitationFailure = 'gone' | 'limited' | 'failed'

export type InvitationPageProps = {
  readonly invitation: Invitation | 'loading' | InvitationFailure
  readonly onRetry: () => void
  readonly onOpenSignIn: () => void
  readonly onSetPassword: (
    password: string,
  ) => Promise<InvitationFailure | undefined>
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
  const { busy, failure, submit, clear } = useSubmit<InvitationFailure>()
  const fault = passwordFault(password)

  async function send() {
    setChecked(true)
    if (fault !== undefined) {
      clear()
      setFocus({})
      return
    }
    const refused = await submit(() => onSetPassword(password))
    if (refused === 'gone') onGone()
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
          failure === undefined || failure === 'gone'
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

// The focus goes to the way on, because the form or button that had it is gone.
function Stopped({
  title,
  detail,
  action,
  onAction,
}: {
  title: string
  detail: string
  action: string
  onAction: () => void
}) {
  const [focus] = useState({})
  return (
    <EntryPage alert title={title} detail={detail}>
      <Button size="lg" focusRequest={focus} onClick={onAction}>
        {action}
      </Button>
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
  const [ended, setEnded] = useState(false)
  if (ended || invitation === 'gone')
    return (
      <Stopped
        title={t('invitationGone')}
        detail={t('invitationGoneDetail')}
        action={t('invitationSignIn')}
        onAction={onOpenSignIn}
      />
    )
  if (invitation === 'failed' || invitation === 'limited')
    return (
      <Stopped
        title={t('invitationFailed')}
        detail={
          invitation === 'limited'
            ? t('signInLimited')
            : t('invitationFailedDetail')
        }
        action={t('drawerRetry')}
        onAction={onRetry}
      />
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
        setEnded(true)
      }}
    />
  )
}
