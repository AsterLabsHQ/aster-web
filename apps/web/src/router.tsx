import { Suspense, lazy, useSyncExternalStore } from 'react'
import {
  createRootRouteWithContext,
  createRouter,
  createRoute,
  Outlet,
} from '@tanstack/react-router'
import type { Session } from '@aster/identity'
import { useMessages, type Message } from '@aster/i18n'
import { reload, parseSearch } from '@aster/platform/browser'
import { Button, ErrorMessage, Heading, Page } from '@aster/ui'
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

const root = createRootRouteWithContext<{ session: Session }>()({
  component: Outlet,
  notFoundComponent: () => <Failure messageKey="notFound" />,
  errorComponent: ({ error }) => <Failure messageKey={errorMessage(error)} />,
})
const index = createRoute({
  getParentRoute: () => root,
  path: '/',
  validateSearch: validateEmpty,
  component: () => (
    <Suspense fallback={<Loading />}>
      <Home />
    </Suspense>
  ),
})
const view = createRoute({
  getParentRoute: () => root,
  path: '/s/$spaceId/p/$projectId/v/$viewId',
  validateSearch: validateDrawer,
  component: ProtectedView,
})
function ProtectedView() {
  const { session } = view.useRouteContext()
  const snapshot = useSyncExternalStore(session.subscribe, session.read)
  const params = view.useParams()
  if (!validView(params)) return <Failure messageKey="badLink" />
  if (snapshot.state !== 'authenticated')
    return <Failure messageKey="forbidden" />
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

export function createShell(session: Session) {
  return createRouter({
    routeTree: root.addChildren([index, view]),
    context: { session },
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
