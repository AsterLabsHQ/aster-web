import {
  InvitationPage,
  SignInPage,
  type InvitationFailure,
  type InvitationPageProps,
  type SignInFailure,
} from '@aster/identity'
import { useMessages } from '@aster/i18n/stories'
import { afterPause, Scope } from '@aster/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { formArgs, type FormArgs } from './form-examples'
import { StoryLocale } from './story-locale'

type Args = FormArgs & {
  page: 'signIn' | 'organization' | 'invitation'
  state?: 'loading' | InvitationFailure | undefined
}

// Passwords that make the simulated server refuse.
const signInRefusals: ReadonlyMap<string, SignInFailure> = new Map([
  ['wrong', 'rejected'],
  ['stranger', 'rejected'],
  ['address', 'noOrganization'],
  ['limit', 'limited'],
  ['offline', 'failed'],
])
const invitationRefusals: ReadonlyMap<string, InvitationFailure> = new Map([
  ['gone-password', 'gone'],
  ['limit-password', 'limited'],
  ['offline-password', 'failed'],
])

function answer<T>(result: T) {
  return new Promise<T>((resolve) => {
    afterPause(() => {
      resolve(result)
    })
  })
}

function Example({ page, state }: Pick<Args, 'page' | 'state'>) {
  const t = useMessages()
  const organization = t('entryOrganization')
  const [current, setCurrent] = useState(state)
  const [invited, setInvited] = useState(page === 'invitation')
  const invitation: InvitationPageProps['invitation'] = current ?? {
    organization,
    name: t('gridPersonA'),
    login: t('entryLogin'),
  }
  if (!invited)
    return (
      <SignInPage
        organization={page === 'signIn' ? undefined : organization}
        onSignIn={({ password }) => answer(signInRefusals.get(password))}
      />
    )
  return (
    <InvitationPage
      invitation={invitation}
      onRetry={() => {
        setCurrent(undefined)
      }}
      onOpenSignIn={() => {
        setInvited(false)
      }}
      onSetPassword={(password) => answer(invitationRefusals.get(password))}
    />
  )
}

const meta = {
  title: 'Pages/Entry',
  args: { ...formArgs, page: 'signIn' },
  argTypes: {
    locale: { control: 'inline-radio', options: ['en', 'zh-CN'] },
    theme: { control: 'inline-radio', options: ['light', 'dark'] },
    density: { control: 'inline-radio', options: ['comfortable', 'compact'] },
    page: { control: false },
    state: { control: false },
  },
  parameters: { layout: 'fullscreen' },
  render: ({ locale, theme, density, page, state }) => (
    <StoryLocale key={locale} locale={locale}>
      <Scope theme={theme} density={density}>
        <Example page={page} state={state} />
      </Scope>
    </StoryLocale>
  ),
} satisfies Meta<Args>
export default meta
type Story = StoryObj<typeof meta>

export const SignIn: Story = {}
export const Organization: Story = { args: { page: 'organization' } }
export const Invitation: Story = { args: { page: 'invitation' } }
export const InvitationLoading: Story = {
  args: { page: 'invitation', state: 'loading' },
}
export const InvitationGone: Story = {
  args: { page: 'invitation', state: 'gone' },
}
export const InvitationLimited: Story = {
  args: { page: 'invitation', state: 'limited' },
}
export const InvitationFailed: Story = {
  args: { page: 'invitation', state: 'failed' },
}
