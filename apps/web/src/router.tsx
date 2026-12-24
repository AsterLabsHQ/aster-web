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
import { useMessages, type Message } from '@aster/i18n'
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
const Page = lazy(async () => ({ default: (await load()).Page }))
const Schedule = lazy(async () => ({ default: (await load()).Schedule }))
const List = lazy(async () => ({ default: (await load()).List }))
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
const index = createRoute({
  getParentRoute: () => member,
  errorComponent: PageFailure,
  path: '/',
  validateSearch: validateEmpty,
  component: Page,
})
const space = createRoute({
  getParentRoute: () => member,
  errorComponent: PageFailure,
  path: '/s/$spaceId',
  validateSearch: validateEmpty,
  component: Page,
})
const schedule = createRoute({
  getParentRoute: () => member,
  errorComponent: PageFailure,
  path: '/s/$spaceId/schedule',
  validateSearch: validateEmpty,
  component: Schedule,
})
const project = createRoute({
  getParentRoute: () => member,
  errorComponent: PageFailure,
  path: '/s/$spaceId/p/$projectId',
  validateSearch: validateEmpty,
  component: Page,
})
const module = createRoute({
  getParentRoute: () => member,
  errorComponent: PageFailure,
  path: '/s/$spaceId/p/$projectId/m/$moduleId',
  validateSearch: validateDrawer,
  component: List,
})
// Until the pages of views exist, the address of a view shows its project.
const view = createRoute({
  getParentRoute: () => member,
  errorComponent: PageFailure,
  path: '/s/$spaceId/p/$projectId/v/$viewId',
  validateSearch: validateDrawer,
  component: Page,
})
const record = createRoute({
  getParentRoute: () => member,
  errorComponent: PageFailure,
  path: '/s/$spaceId/p/$projectId/r/$recordId',
  validateSearch: validateEmpty,
  component: Page,
})

export function createShell(context: Context) {
  return createRouter({
    routeTree: root.addChildren([
      member.addChildren([
        index,
        space,
        schedule,
        project,
        module,
        view,
        record,
      ]),
    ]),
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
