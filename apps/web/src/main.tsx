import './validation'
import { Component, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from '@tanstack/react-router'
import { LocaleProvider, type Message } from '@aster/i18n'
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
import { LookContext, type Look } from './look'
import {
  errorMessage,
  invitationToken,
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
  const [look, setLook] = useState<Look>({
    theme: 'light',
    density: 'comfortable',
  })
  return (
    <LookContext value={{ look, onLookChange: setLook }}>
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
function render(locale: 'en' | 'zh-CN', page: ReactNode) {
  setLanguage(locale)
  root.render(
    <LocaleProvider locale={locale}>
      <Appearance>
        <GlobalBoundary>{page}</GlobalBoundary>
      </Appearance>
    </LocaleProvider>,
  )
}

function App({
  app: { session, access, api },
  invitation,
}: {
  app: Awaited<ReturnType<typeof bootstrap>>
  invitation: string | undefined
}) {
  const [router] = useState(() => createShell({ session, access, api }))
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
  const invitation = invitationToken(address())
  const rejected = invitation === undefined && !validAddress(address())
  // The token of an invitation leaves the address before anything else happens.
  if (rejected || invitation !== undefined) clearParameters()
  onFragment(() => {
    // No page has a fragment of its own. Loading again checks it and removes it.
    if (address().hash) reload()
  })
  render('en', <Loading />)
  let app
  try {
    app = await bootstrap()
  } catch {
    render('en', <Failure messageKey="config" />)
    return
  }
  if (rejected) {
    render(app.config.locale, <Failure messageKey="badLink" />)
    return
  }
  onPageHide(() => {
    if (app.session.read().state === 'authenticated') app.session.lock()
  })
  onPageRestore(() => {
    app.session.verify().catch(reportError)
  })
  render(app.config.locale, <App app={app} invitation={invitation} />)
  if (invitation === undefined) await app.session.verify()
}

void start().catch((error: unknown) => {
  reportError(error)
  render('en', <Failure messageKey="failure" />)
})
