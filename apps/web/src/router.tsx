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
const index = createRoute({
  getParentRoute: () => member,
  errorComponent: PageFailure,
  path: '/',
  validateSearch: validateEmpty,
  component: Page,
})
const inbox = createRoute({
  getParentRoute: () => member,
  errorComponent: PageFailure,
  path: '/inbox',
  validateSearch: validateEmpty,
  component: Page,
})
const directory = createRoute({
  getParentRoute: () => member,
  errorComponent: PageFailure,
  path: '/members',
  validateSearch: validateEmpty,
  component: Page,
})
const recycleBin = createRoute({
  getParentRoute: () => member,
  errorComponent: PageFailure,
  path: '/recycle-bin',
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
  component: Page,
})
const spaceMembers = createRoute({
  getParentRoute: () => member,
  errorComponent: PageFailure,
  path: '/s/$spaceId/members',
  validateSearch: validateEmpty,
  component: Page,
})
const spaceSettings = createRoute({
  getParentRoute: () => member,
  errorComponent: PageFailure,
  path: '/s/$spaceId/settings',
  validateSearch: validateEmpty,
  component: Page,
})
const spaceAudit = createRoute({
  getParentRoute: () => member,
  errorComponent: PageFailure,
  path: '/s/$spaceId/audit',
  validateSearch: validateEmpty,
  component: Page,
})
const project = createRoute({
  getParentRoute: () => member,
  errorComponent: PageFailure,
  path: '/s/$spaceId/p/$projectId',
  validateSearch: validateEmpty,
  component: Page,
})
const projectMembers = createRoute({
  getParentRoute: () => member,
  errorComponent: PageFailure,
  path: '/s/$spaceId/p/$projectId/members',
  validateSearch: validateEmpty,
  component: Page,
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
        inbox,
        directory,
        recycleBin,
        space,
        schedule,
        spaceMembers,
        spaceSettings,
        spaceAudit,
        project,
        projectMembers,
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
}
