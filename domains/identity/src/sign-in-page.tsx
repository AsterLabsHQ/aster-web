import { useMessages } from '@aster/i18n'
import { CredentialField, EntryForm, EntryPage } from '@aster/ui'
import { useState } from 'react'
import { useSubmit, type EntryFailure } from './use-submit'

export type Credentials = { readonly login: string; readonly password: string }

export type SignInPageProps = {
  // The name of the organization, when the address belongs to one.
  readonly organization?: string | undefined
  // Resolves with the reason when the sign-in did not work.
  readonly onSignIn: (
    credentials: Credentials,
  ) => Promise<EntryFailure | undefined>
}

type Missing = { readonly login: boolean; readonly password: boolean }

export function SignInPage({ organization, onSignIn }: SignInPageProps) {
  const t = useMessages()
  const [login, setLogin] = useState('')
  const [password, setPassword] = useState('')
  const [missing, setMissing] = useState<Missing>()
  const [focus, setFocus] = useState<{ field: keyof Credentials }>({
    field: 'login',
  })
  const { busy, failure, submit } = useSubmit()
  const account = login.trim()

  async function send() {
    const next = { login: account === '', password: password === '' }
    if (next.login || next.password) {
      setMissing(next)
      setFocus({ field: next.login ? 'login' : 'password' })
      return
    }
    setMissing(undefined)
    const refused = await submit(() => onSignIn({ login: account, password }))
    if (refused !== undefined) setFocus({ field: 'password' })
  }
  function failureText(reason: EntryFailure) {
    switch (reason) {
      case 'rejected':
        return t('signInRejected')
      case 'limited':
        return t('signInLimited')
      case 'failed':
        return t('signInFailed')
    }
  }
  return (
    <EntryPage
      title={
        organization === undefined
          ? t('signInTitle')
          : t('signInTo', { organization })
      }
      note={t('signInHelp')}
    >
      <EntryForm
        submitLabel={t('signIn')}
        busyLabel={busy ? t('signInBusy') : undefined}
        error={failure && failureText(failure)}
        onSubmit={() => {
          void send()
        }}
      >
        <CredentialField
          kind="login"
          label={t('signInLogin')}
          value={login}
          onChange={setLogin}
          error={
            missing?.login === true && account === ''
              ? t('signInLoginRequired')
              : undefined
          }
          focusRequest={focus.field === 'login' ? focus : undefined}
        />
        <CredentialField
          kind="password"
          label={t('signInPassword')}
          value={password}
          onChange={setPassword}
          reveal={{ show: t('passwordShow'), hide: t('passwordHide') }}
          error={
            missing?.password === true && password === ''
              ? t('signInPasswordRequired')
              : undefined
          }
          focusRequest={focus.field === 'password' ? focus : undefined}
        />
      </EntryForm>
    </EntryPage>
  )
}
