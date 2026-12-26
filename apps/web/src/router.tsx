import {
  Suspense,
  lazy,
  useContext,
  useState,
  useSyncExternalStore,
} from 'react'
import {
  createRootRouteWithContext,
  createRouter,
  createRoute,
  Outlet,
  useParams,
} from '@tanstack/react-router'
import type { Session } from '@aster/identity'
import { useMessages, type Message } from '@aster/i18n/web'
import { reload, parseSearch } from '@aster/platform/browser'
import { QueryScope } from '@aster/platform'
import { Button, EntryPage } from '@aster/ui'
import type { Access, Api } from './composition'
import { SignIn, Unverified } from './entry'
import { LookContext } from './look'
import { usePageTitle } from './title'
import {
  AssetLoadFailure,
  errorMessage,
  reportError,
  validateDrawer,
  validateEmpty,
  validateSection,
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

type Context = { session: Session; access: Access; api: Api }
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
  const { session, access, api } = member.useRouteContext()
  const snapshot = useSyncExternalStore(session.subscribe, session.read)
  const params = useParams({ strict: false })
  const settings = useContext(LookContext)
  if (!validPlace(params)) return <Failure messageKey="badLink" />
  if (snapshot.state === 'authenticated')
    // Nothing on the screen outlives the session that it belongs to.
    return (
      <QueryScope key={snapshot.epoch} queries={snapshot.queries}>
        <Suspense fallback={<Loading />}>
          {settings && (
            <Frame
              api={api}
              person={snapshot.principal}
              look={settings.look}
              onLookChange={settings.onLookChange}
              onChangePassword={access.changePassword}
              onSignOut={access.signOut}
            />
          )}
        </Suspense>
      </QueryScope>
    )
  const { state } = snapshot
  if (state === 'anonymous') return <SignIn onSignIn={access.signIn} />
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
// A page that can show an item beside it.
function pageWithDrawer<const Path extends string>(path: Path) {
  return createRoute({
    getParentRoute: () => member,
    errorComponent: PageFailure,
    path,
    validateSearch: validateDrawer,
    component: Page,
  })
}
const settings = createRoute({
  getParentRoute: () => member,
  errorComponent: PageFailure,
  path: '/s/$spaceId/p/$projectId/settings',
  validateSearch: validateSection,
  component: Page,
})
const pages = member.addChildren([
  page('/'),
  page('/inbox'),
  page('/my-work'),
  page('/members'),
  page('/recycle-bin'),
  page('/s/$spaceId'),
  page('/s/$spaceId/schedule'),
  page('/s/$spaceId/members'),
  page('/s/$spaceId/settings'),
  page('/s/$spaceId/audit'),
  page('/s/$spaceId/p/$projectId'),
  page('/s/$spaceId/p/$projectId/archive'),
  page('/s/$spaceId/p/$projectId/members'),
  settings,
  pageWithDrawer('/s/$spaceId/p/$projectId/m/$moduleId'),
  pageWithDrawer('/s/$spaceId/p/$projectId/v/$viewId'),
  page('/s/$spaceId/p/$projectId/r/$recordId'),
])

export function createShell(context: Context) {
  return createRouter({
    routeTree: root.addChildren([pages]),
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
  interface HistoryState {
    // The entry before this one is the list without an item.
    listBehind?: boolean
  }
}
