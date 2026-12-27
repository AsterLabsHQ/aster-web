import './validation'
import { Component, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from '@tanstack/react-router'
import { LocaleProvider, loadTexts, startTexts, type Texts } from '@aster/i18n'
import { type Message } from '@aster/i18n/web'
import {
  address,
  clearParameters,
  onFragment,
  onPageHide,
  onPageRestore,
  reload,
  mount,
  setLanguage,
} from '@aster/platform/browser'
import { Scope } from '@aster/ui'
import '@aster/ui/styles.css'
import { bootstrap } from './composition'
import { InvitationEntry } from './entry'
import { keepLook, keptLook, LookContext, type Look } from './look'
import {
  AssetLoadFailure,
  errorMessage,
  invitationToken,
  providerReturn,
  reportError,
  validAddress,
} from './policy'
import { createShell, Failure, Loading } from './router'

class GlobalBoundary extends Component<
  { children: ReactNode },
  { message: Message | null }
> {
  override state: { message: Message | null } = { message: null }

  static getDerivedStateFromError(error: unknown) {
    return { message: errorMessage(error) }
  }
  override render() {
    return this.state.message ? (
      <Failure messageKey={this.state.message} />
    ) : (
      this.props.children
    )
  }
}

function Appearance({ children }: { children: ReactNode }) {
  const [look, setLook] = useState(keptLook)
  function change(next: Look) {
    keepLook(next)
    setLook(next)
  }
  return (
    <LookContext value={{ look, onLookChange: change }}>
      <Scope theme={look.theme} density={look.density}>
        {children}
      </Scope>
    </LookContext>
  )
}

const root = mount(createRoot, {
  onCaughtError: reportError,
  onUncaughtError: reportError,
  onRecoverableError: reportError,
})
function render(texts: Texts, page: ReactNode) {
  setLanguage(texts.locale)
  root.render(
    <LocaleProvider texts={texts}>
      <Appearance>
        <GlobalBoundary>{page}</GlobalBoundary>
      </Appearance>
    </LocaleProvider>,
  )
}

function App({
  app: { session, access, api },
  invitation,
  provider,
}: {
  app: Awaited<ReturnType<typeof bootstrap>>
  invitation: string | undefined
  provider: ReturnType<typeof providerReturn>
}) {
  const [router] = useState(() =>
    createShell({ session, access, api }, provider),
  )
  const [token, setToken] = useState(invitation)
  function leave() {
    setToken(undefined)
  }
  if (token === undefined) return <RouterProvider router={router} />
  return (
    <InvitationEntry
      token={token}
      access={access}
      onLeave={leave}
      onOpenSignIn={() => {
        session.verify().catch(reportError)
        leave()
      }}
    />
  )
}

async function start() {
  const initial = address()
  const invitation = invitationToken(initial)
  const provider = providerReturn(initial)
  const rejected =
    invitation === undefined && !provider && !validAddress(initial)
  // The token of an invitation leaves the address before anything else happens.
  if (provider || rejected || invitation !== undefined) clearParameters()
  onFragment(() => {
    // No page has a fragment of its own. Loading again checks it and removes it.
    if (address().hash) reload()
  })
  render(startTexts('en'), <Loading />)
  let app
  try {
    app = await bootstrap()
  } catch {
    render(startTexts('en'), <Failure messageKey="config" />)
    return
  }
  const { locale } = app.config
  if (rejected) {
    render(startTexts(locale), <Failure messageKey="badLink" />)
    return
  }
  onPageHide(() => {
    if (app.session.read().state === 'authenticated') app.session.lock()
  })
  onPageRestore(() => {
    app.session.verify().catch(reportError)
  })
  render(startTexts(locale), <Loading />)
  const page = <App app={app} invitation={invitation} provider={provider} />
  async function open() {
    let texts
    try {
      texts = await loadTexts(locale, () => new AssetLoadFailure())
    } catch {
      reportError(new AssetLoadFailure())
      render(startTexts(locale), <Failure messageKey="loadFailure" />)
      return
    }
    render(texts, page)
  }
  await Promise.all([
    open(),
    // Nobody waits for the session longer than for the texts.
    invitation === undefined && app.session.verify(),
  ])
}

void start().catch((error: unknown) => {
  reportError(error)
  render(startTexts('en'), <Failure messageKey="failure" />)
})
