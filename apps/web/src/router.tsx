import { Fragment, Suspense, lazy, useState, useSyncExternalStore } from 'react'
import {
  createRootRouteWithContext,
  createRouter,
  createRoute,
  Outlet,
} from '@tanstack/react-router'
import type { Credentials, Session } from '@aster/identity'
import { useMessages, type Message } from '@aster/i18n'
import { reload, parseSearch } from '@aster/platform/browser'
import { Button, ErrorMessage, Heading, Page } from '@aster/ui'
import type { Access } from './composition'
import { SignIn, Unverified } from './entry'
import { usePageTitle } from './title'
import {
  AssetLoadFailure,
  errorMessage,
  reportError,
  validateDrawer,
  validateEmpty,
  validView,
} from './policy'

const Home = lazy(async () => {
  try {
    const module = await import('./home')
    return { default: module.Home }
  } catch {
    // Import rejections alone cannot distinguish a release from a network failure.
    throw new AssetLoadFailure()
  }
})

export function Loading() {
  const title = usePageTitle('loading')
  return <output>{title}</output>
}
export function Failure({ messageKey: message }: { messageKey: Message }) {
  const t = useMessages()
  const title = usePageTitle(message)
  return (
    <Page>
      <ErrorMessage>{title}</ErrorMessage>
      {(message === 'failure' ||
        message === 'loadFailure' ||
        message === 'config') && (
        <Button variant="primary" onClick={reload}>
          {t('reload')}
        </Button>
      )}
    </Page>
  )
}

const root = createRootRouteWithContext<{
  session: Session
  access: Access
}>()({
  component: Outlet,
  notFoundComponent: () => <Failure messageKey="notFound" />,
  errorComponent: ({ error }) => <Failure messageKey={errorMessage(error)} />,
})
// The routes below need a member. Everyone else signs in at the same address.
const member = createRoute({
  getParentRoute: () => root,
  id: 'member',
  component: MemberGate,
})
function MemberGate() {
  const { session, access } = member.useRouteContext()
  const { state, epoch } = useSyncExternalStore(session.subscribe, session.read)
  const [entering, setEntering] = useState(false)
  async function signIn(credentials: Credentials) {
    setEntering(true)
    try {
      return await access.signIn(credentials)
    } finally {
      setEntering(false)
    }
  }
  if (state === 'authenticated')
    // Nothing on the screen outlives the session that it belongs to.
    return (
      <Fragment key={epoch}>
        <Outlet />
      </Fragment>
    )
  // The form stays while the session that it opened is read.
  if (entering || state === 'anonymous') return <SignIn onSignIn={signIn} />
  if (state === 'locked')
    return (
      <Unverified
        onRetry={() => {
          session.verify().catch(reportError)
        }}
      />
    )
  return <Loading />
}
const index = createRoute({
  getParentRoute: () => member,
  path: '/',
  validateSearch: validateEmpty,
  component: () => {
    const { access } = index.useRouteContext()
    return (
      <Suspense fallback={<Loading />}>
        <Home onSignOut={access.signOut} />
      </Suspense>
    )
  },
})
const view = createRoute({
  getParentRoute: () => member,
  path: '/s/$spaceId/p/$projectId/v/$viewId',
  validateSearch: validateDrawer,
  component: ProtectedView,
})
function ProtectedView() {
  const params = view.useParams()
  if (!validView(params)) return <Failure messageKey="badLink" />
  return <Workspace />
}

function Workspace() {
  const title = usePageTitle('title')
  return (
    <Page>
      <Heading>{title}</Heading>
    </Page>
  )
}

export function createShell(context: { session: Session; access: Access }) {
  return createRouter({
    routeTree: root.addChildren([member.addChildren([index, view])]),
    context,
    parseSearch,
    defaultPreload: false,
    defaultPendingComponent: Loading,
    defaultOnCatch: reportError,
    defaultErrorComponent: ({ error }) => (
      <Failure messageKey={errorMessage(error)} />
    ),
  })
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createShell>
  }
}
