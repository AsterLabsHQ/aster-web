import { useEffect, useState } from 'react'
import {
  InvitationPage,
  SignInPage,
  type Invitation,
  type InvitationFailure,
} from '@aster/identity'
import { useMessages } from '@aster/i18n/web'
import { ResourceOwner } from '@aster/platform'
import { Button, EntryPage } from '@aster/ui'
import type { Access } from './composition'
import { reportError } from './policy'
import { usePageTitle } from './title'

export function SignIn({
  onSignIn,
  expired,
  signInError,
}: {
  onSignIn: Access['signIn']
  expired: boolean
  signInError: string | undefined
}) {
  const t = useMessages()
  usePageTitle('signInTitle')
  return (
    <SignInPage
      onSignIn={onSignIn}
      notice={expired ? t('sessionEnded') : undefined}
      signInError={signInError}
    />
  )
}

// The server gave no usable answer about the session.
export function Unverified({ onRetry }: { onRetry: () => void }) {
  const t = useMessages()
  const title = usePageTitle('sessionUnverified')
  const [focus] = useState({})
  return (
    <EntryPage alert title={title} detail={t('invitationFailedDetail')}>
      <Button size="lg" focusRequest={focus} onClick={onRetry}>
        {t('drawerRetry')}
      </Button>
    </EntryPage>
  )
}

export function InvitationEntry({
  token,
  access,
  onLeave,
  onOpenSignIn,
}: {
  token: string
  access: Access
  onLeave: () => void
  onOpenSignIn: () => void
}) {
  const [invitation, setInvitation] = useState<
    Invitation | 'loading' | InvitationFailure
  >('loading')
  usePageTitle(
    invitation === 'gone'
      ? 'invitationGone'
      : invitation === 'failed' || invitation === 'limited'
        ? 'invitationFailed'
        : 'invitationPage',
  )
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const owner = new ResourceOwner()
    owner
      .run((signal) => access.openInvitation(token, signal), setInvitation)
      .catch(reportError)
    return () => {
      owner.dispose()
    }
  }, [access, token, attempt])
  async function setPassword(password: string) {
    const failure = await access.setPassword(token, password)
    if (failure === undefined) onLeave()
    return failure
  }
  return (
    <InvitationPage
      invitation={invitation}
      onRetry={() => {
        setInvitation('loading')
        setAttempt(attempt + 1)
      }}
      onOpenSignIn={onOpenSignIn}
      onSetPassword={setPassword}
    />
  )
}
