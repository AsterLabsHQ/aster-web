import './validation'
import { Component, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from '@tanstack/react-router'
import { LocaleProvider, type Message } from '@aster/i18n'
import {
  address,
  clearParameters,
  onPageHide,
  mount,
  setLanguage,
} from '@aster/platform/browser'
import '@aster/ui/styles.css'
import { bootstrap } from './composition'
import { errorMessage, reportError, validAddress } from './policy'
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

const root = mount(createRoot, {
  onCaughtError: reportError,
  onUncaughtError: reportError,
  onRecoverableError: reportError,
})
function render(locale: 'en' | 'zh-CN', page: ReactNode) {
  setLanguage(locale)
  root.render(
    <LocaleProvider locale={locale}>
      <GlobalBoundary>{page}</GlobalBoundary>
    </LocaleProvider>,
  )
}

async function start() {
  const rejected = !validAddress(address())
  if (rejected) clearParameters()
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
    app.session.lock()
  })
  render(
    app.config.locale,
    <RouterProvider router={createShell(app.session)} />,
  )
}

void start().catch((error: unknown) => {
  reportError(error)
  render('en', <Failure messageKey="failure" />)
})
