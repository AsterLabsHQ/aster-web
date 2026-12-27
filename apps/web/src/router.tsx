import { Suspense, lazy, useState, useSyncExternalStore } from 'react'
import {
  createBrowserHistory,
  createRootRouteWithContext,
  createRouter,
  createRoute,
  Outlet,
  stringifySearchWith,
  useParams,
  useLocation,
} from '@tanstack/react-router'
import type { Session } from '@aster/identity'
import { useMessages, type Message } from '@aster/i18n/web'
import { reload, parseSearch } from '@aster/platform/browser'
import { QueryScope } from '@aster/platform'
import { Button, EntryPage } from '@aster/ui'
import type { Access, Api } from './composition'
import { moduleAddress, panoramaAddress, viewAddress } from './addresses'
import { SignIn, Unverified } from './entry'
import { usePageTitle } from './title'
import {
  AssetLoadFailure,
  errorMessage,
  type providerReturn,
  reportError,
  validateDrawer,
  validateEmpty,
  validatePanorama,
  validateSection,
  validateView,
  validPlace,
} from './policy'

// The product loads after the sign-in, in one part.
const load = async () => {
  try {
    return await import('./frame')
  } catch {
    // Import rejections alone cannot distinguish a release from a network failure.
    throw new AssetLoadFailure()
  }
}
const Frame = lazy(async () => ({ default: (await load()).Frame }))
// One component for every page. Another one would hide the frame when it is first shown.
const Page = lazy(async () => ({ default: (await load()).Page }))
const PageFailure = lazy(async () => ({ default: (await load()).PageFailure }))

export function Loading() {
  const title = usePageTitle('loading')
  return <output>{title}</output>
}
export function Failure({ messageKey: message }: { messageKey: Message }) {
  const t = useMessages()
  const title = usePageTitle(message)
  const [focus] = useState({})
  return (
    <EntryPage alert title={title}>
      {(message === 'failure' ||
        message === 'loadFailure' ||
        message === 'config') && (
        <Button size="lg" focusRequest={focus} onClick={reload}>
          {t('reload')}
        </Button>
      )}
    </EntryPage>
  )
}

type Context = {
  session: Session
  access: Access
  api: Api
  signInError?: string | undefined
}
const root = createRootRouteWithContext<Context>()({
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
  const { session, access, api, signInError } = member.useRouteContext()
  const snapshot = useSyncExternalStore(session.subscribe, session.read)
  const params = useParams({ strict: false })
  const visit = useLocation({ select: (location) => location.state.__TSR_key })
  const epoch = snapshot.state === 'unknown' ? undefined : snapshot.epoch
  const [arrival, setArrival] = useState({ visit, error: signInError, epoch })
  // Bind the callback to the first resolved login and the original history entry.
  const left =
    arrival.visit !== visit ||
    (arrival.epoch !== undefined && arrival.epoch !== epoch)
  const error = left ? undefined : arrival.error
  if (arrival.error !== undefined && (left || arrival.epoch !== epoch))
    setArrival({ visit, error, epoch })
  if (!validPlace(params)) return <Failure messageKey="badLink" />
  if (snapshot.state === 'authenticated')
    // Nothing on the screen outlives the session that it belongs to.
    return (
      <QueryScope key={snapshot.epoch} queries={snapshot.queries}>
        <Suspense fallback={<Loading />}>
          <Frame
            api={api}
            person={snapshot.principal}
            signInError={error}
            onChangePassword={access.changePassword}
            onSignOut={access.signOut}
          />
        </Suspense>
      </QueryScope>
    )
  const { state } = snapshot
  if (state === 'anonymous')
    return (
      <SignIn
        onSignIn={access.signIn}
        expired={snapshot.expired === true}
        signInError={error}
      />
    )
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
// `pages.tsx` says what each address shows.
function page<const Path extends string>(path: Path) {
  return createRoute({
    getParentRoute: () => member,
    errorComponent: PageFailure,
    path,
    validateSearch: validateEmpty,
    component: Page,
  })
}
const moduleList = createRoute({
  getParentRoute: () => member,
  errorComponent: PageFailure,
  path: moduleAddress,
  validateSearch: validateDrawer,
  component: Page,
})
const savedList = createRoute({
  getParentRoute: () => member,
  errorComponent: PageFailure,
  path: viewAddress,
  validateSearch: validateView,
  component: Page,
})
const settings = createRoute({
  getParentRoute: () => member,
  errorComponent: PageFailure,
  path: '/s/$spaceId/p/$projectId/settings',
  validateSearch: validateSection,
  component: Page,
})
const personal = createRoute({
  getParentRoute: () => member,
  errorComponent: PageFailure,
  path: '/settings',
  validateSearch: validateSection,
  component: Page,
})
const panorama = createRoute({
  getParentRoute: () => member,
  errorComponent: PageFailure,
  path: panoramaAddress,
  validateSearch: validatePanorama,
  component: Page,
})
const organization = createRoute({
  getParentRoute: () => member,
  errorComponent: PageFailure,
  path: '/organization',
  validateSearch: validateSection,
  component: Page,
})
const pages = member.addChildren([
  page('/'),
  personal,
  organization,
  page('/inbox'),
  page('/my-work'),
  page('/views'),
  panorama,
  page('/my-work/time'),
  page('/members'),
  page('/recycle-bin'),
  page('/p/$projectId'),
  page('/p/$projectId/members'),
  page('/s/$spaceId'),
  page('/s/$spaceId/schedule'),
  page('/s/$spaceId/members'),
  page('/s/$spaceId/groups'),
  page('/s/$spaceId/channels'),
  page('/s/$spaceId/settings'),
  page('/s/$spaceId/audit'),
  page('/s/$spaceId/p/$projectId'),
  page('/s/$spaceId/p/$projectId/archive'),
  page('/s/$spaceId/p/$projectId/members'),
  page('/s/$spaceId/p/$projectId/boards'),
  page('/s/$spaceId/p/$projectId/boards/$boardId'),
  page('/s/$spaceId/p/$projectId/sprints'),
  page('/s/$spaceId/p/$projectId/sprints/$sprintId'),
  settings,
  moduleList,
  savedList,
  page('/s/$spaceId/p/$projectId/r/$recordId'),
])

export function createShell(
  context: Context,
  provider?: ReturnType<typeof providerReturn>,
) {
  const history = createBrowserHistory()
  if (provider) history.replace('/settings?section=security')
  return createRouter({
    history,
    routeTree: root.addChildren([pages]),
    context: { ...context, signInError: provider?.error },
    parseSearch,
    // Our parser keeps opaque string IDs, including those that look like JSON.
    stringifySearch: stringifySearchWith(JSON.stringify),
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
  interface HistoryState {
    // The entry before this one is the list without an item.
    listBehind?: boolean
    focusView?: boolean
  }
}
