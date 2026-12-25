import { useUnread } from '@aster/inbox'
import { useMessages } from '@aster/i18n'
import { onSearchKeys, reload, setTitle } from '@aster/platform/browser'
import {
  ProjectPage,
  SpacePage,
  SpaceSidebar,
  SpacesPage,
  type Places,
  type Workspace,
} from '@aster/spaces'
import {
  AccountMenu,
  AppRail,
  AppShell,
  Button,
  EmptyState,
  IconButton,
  Menu,
  MenuCheckboxItem,
  MenuItem,
  MenuSeparator,
  PageHeader,
  PlaceSkeleton,
  Toaster,
  useToast,
  type AccountMenuProps,
  type FormDialogProps,
  type MenuProps,
  type NavTarget,
  type RailAction,
  type RailItem,
} from '@aster/ui'
import { Outlet, useMatch, useParams, useRouter } from '@tanstack/react-router'
import {
  Suspense,
  createContext,
  useContext,
  useEffect,
  useEffectEvent,
  useState,
  type ReactNode,
} from 'react'
import type { Look } from './look'
import { NewItem } from './new-item'
import { NewProject, NewSpace } from './new-place'
import { part } from './part'
import { errorMessage } from './policy'
import { usePageTitle } from './title'
import type { Access, Api } from './composition'

// The page of a work item brings the reader of Markdown with it.
function recordPart() {
  return part(
    async () => (await import('./record')).RecordRoute,
    () => {
      RecordRoute = recordPart()
    },
  )
}
let RecordRoute = recordPart()
function schedulePart() {
  return part(
    async () => (await import('./schedule')).ScheduleRoute,
    () => {
      ScheduleRoute = schedulePart()
    },
  )
}
let ScheduleRoute = schedulePart()
function membersPart() {
  return part(
    async () => (await import('./members')).MembersRoute,
    () => {
      MembersRoute = membersPart()
    },
  )
}
let MembersRoute = membersPart()
function settingsPart() {
  return part(
    async () => (await import('./settings')).SettingsRoute,
    () => {
      SettingsRoute = settingsPart()
    },
  )
}
let SettingsRoute = settingsPart()
function auditPart() {
  return part(
    async () => (await import('./audit')).AuditRoute,
    () => {
      AuditRoute = auditPart()
    },
  )
}
let AuditRoute = auditPart()
function recycleBinPart() {
  return part(
    async () => (await import('./recycle-bin')).RecycleBinRoute,
    () => {
      RecycleBinRoute = recycleBinPart()
    },
  )
}
let RecycleBinRoute = recycleBinPart()
function recycleProjectPart() {
  return part(
    async () => (await import('./recycle-bin')).RecycleProjectDialog,
    () => {
      RecycleProjectDialog = recycleProjectPart()
    },
  )
}
let RecycleProjectDialog = recycleProjectPart()
// The rail shows only how many messages wait.
function inboxPart() {
  return part(
    async () => (await import('./inbox')).InboxRoute,
    () => {
      InboxRoute = inboxPart()
    },
  )
}
let InboxRoute = inboxPart()
function directoryPart() {
  return part(
    async () => (await import('./directory')).DirectoryRoute,
    () => {
      DirectoryRoute = directoryPart()
    },
  )
}
let DirectoryRoute = directoryPart()

const bringSearch = async () => (await import('./search')).SearchPart
const bringPassword = async () =>
  (await import('./password')).ChangePasswordDialog

const schedule = '/member/s/$spaceId/schedule'
const spaceMembers = '/member/s/$spaceId/members'
const spaceSettings = '/member/s/$spaceId/settings'
const spaceAudit = '/member/s/$spaceId/audit'
const projectMembers = '/member/s/$spaceId/p/$projectId/members'
const inbox = '/member/inbox'
const directory = '/member/members'
const recycleBin = '/member/recycle-bin'
// The pages that their address names by a word of its own.
function useSpecialPage() {
  const planning = useMatch({ from: schedule, shouldThrow: false })
  const ofSpace = useMatch({ from: spaceMembers, shouldThrow: false })
  const ofProject = useMatch({ from: projectMembers, shouldThrow: false })
  const settings = useMatch({ from: spaceSettings, shouldThrow: false })
  const audit = useMatch({ from: spaceAudit, shouldThrow: false })
  return {
    beside: planning
      ? ('schedule' as const)
      : (ofSpace ?? ofProject)
        ? ('members' as const)
        : settings
          ? ('settings' as const)
          : audit
            ? ('audit' as const)
            : undefined,
    reading: useMatch({ from: inbox, shouldThrow: false }) !== undefined,
    inDirectory:
      useMatch({ from: directory, shouldThrow: false }) !== undefined,
    recycling: useMatch({ from: recycleBin, shouldThrow: false }) !== undefined,
  }
}

export type FrameProps = {
  api: Api
  person: {
    readonly memberId: string
    readonly name: string
    readonly tenantAdmin: boolean
  }
  look: Look
  onLookChange: (look: Look) => void
  onChangePassword: Access['changePassword']
  onSignOut: Access['signOut']
}

type Surroundings = {
  readonly places: Places
  readonly api: Api
  readonly me: string
  readonly tenantAdmin: boolean
}
const FrameContext = createContext<Surroundings | undefined>(undefined)
function useFrame() {
  const frame = useContext(FrameContext)
  if (!frame) throw new Error('FRAME_MISSING')
  return frame
}

function useLinks(onFollowed: () => void): Places['links'] & {
  readonly inbox: NavTarget
  readonly directory: NavTarget
} {
  const router = useRouter()
  function link({ href }: { href: string }): NavTarget {
    return {
      href,
      onFollow: () => {
        onFollowed()
        router.history.push(href)
      },
    }
  }
  return {
    inbox: link(router.buildLocation({ to: '/inbox' })),
    directory: link(router.buildLocation({ to: '/members' })),
    spaces: link(router.buildLocation({ to: '/' })),
    recycleBin: link(router.buildLocation({ to: '/recycle-bin' })),
    space: (spaceId) =>
      link(router.buildLocation({ to: '/s/$spaceId', params: { spaceId } })),
    project: (spaceId, projectId) =>
      link(
        router.buildLocation({
          to: '/s/$spaceId/p/$projectId',
          params: { spaceId, projectId },
        }),
      ),
    record: (spaceId, projectId, recordId) =>
      link(
        router.buildLocation({
          to: '/s/$spaceId/p/$projectId/r/$recordId',
          params: { spaceId, projectId, recordId },
        }),
      ),
    schedule: (spaceId) =>
      link(
        router.buildLocation({
          to: '/s/$spaceId/schedule',
          params: { spaceId },
        }),
      ),
    members: (spaceId, projectId) =>
      link(
        projectId === undefined
          ? router.buildLocation({
              to: '/s/$spaceId/members',
              params: { spaceId },
            })
          : router.buildLocation({
              to: '/s/$spaceId/p/$projectId/members',
              params: { spaceId, projectId },
            }),
      ),
    settings: (spaceId) =>
      link(
        router.buildLocation({
          to: '/s/$spaceId/settings',
          params: { spaceId },
        }),
      ),
    audit: (spaceId) =>
      link(
        router.buildLocation({
          to: '/s/$spaceId/audit',
          params: { spaceId },
        }),
      ),
  }
}

function Account({
  person,
  look,
  onLookChange,
  onChangePassword,
  onSignOut,
}: Omit<FrameProps, 'api'>) {
  const t = useMessages()
  const { show } = useToast()
  const [avatar] = useState<NonNullable<AccountMenuProps['triggerRef']>>({
    current: null,
  })
  const [password, setPassword] = useState<{
    ChangePasswordDialog: Awaited<ReturnType<typeof bringPassword>>
    open: boolean
  }>()
  function changePassword() {
    bringPassword().then(
      (ChangePasswordDialog) => {
        setPassword({ ChangePasswordDialog, open: true })
      },
      () => {
        show({
          id: 'password',
          tone: 'destructive',
          title: t('passwordChangeLoadFailed'),
          action: { label: t('reload'), onSelect: reload },
        })
      },
    )
  }
  function confirmPassword() {
    show({
      id: 'password',
      tone: 'success',
      title: t('passwordChangeDone'),
      detail: t('passwordChangeDoneDetail'),
    })
  }
  function closePassword() {
    setPassword((current) => current && { ...current, open: false })
  }
  // Nothing that somebody typed stays in memory.
  function forgetPassword() {
    setPassword(undefined)
  }
  async function signOut() {
    if (await onSignOut()) return
    show({
      id: 'sign-out',
      tone: 'destructive',
      title: t('signOutFailed'),
      action: {
        label: t('drawerRetry'),
        onSelect: () => {
          void signOut()
        },
      },
    })
  }
  return (
    <>
      <AccountMenu
        name={person.name}
        memberId={person.memberId}
        triggerRef={avatar}
      >
        <MenuCheckboxItem
          checked={look.theme === 'dark'}
          onCheckedChange={(dark) => {
            onLookChange({ ...look, theme: dark ? 'dark' : 'light' })
          }}
        >
          {t('dark')}
        </MenuCheckboxItem>
        <MenuCheckboxItem
          checked={look.density === 'compact'}
          onCheckedChange={(compact) => {
            onLookChange({
              ...look,
              density: compact ? 'compact' : 'comfortable',
            })
          }}
        >
          {t('compact')}
        </MenuCheckboxItem>
        <MenuSeparator />
        <MenuItem icon="Pencil" onSelect={changePassword}>
          {t('passwordChangeTitle')}
        </MenuItem>
        <MenuItem
          icon="LogOut"
          onSelect={() => {
            void signOut()
          }}
        >
          {t('signOut')}
        </MenuItem>
      </AccountMenu>
      {password && (
        <password.ChangePasswordDialog
          open={password.open}
          returnFocus={avatar}
          onSubmit={onChangePassword}
          onChanged={confirmPassword}
          onClose={closePassword}
          onClosed={forgetPassword}
        />
      )}
    </>
  )
}

// The entry of the inbox in the rail, with how many messages wait.
function useInboxItem(
  { unread }: Api,
  to: NavTarget,
  current: boolean,
): RailItem {
  const t = useMessages()
  const count = useUnread(unread) ?? 0
  return {
    ...to,
    id: 'inbox',
    icon: 'Inbox',
    text: t('inbox'),
    current,
    unread: {
      count,
      label: t('inboxCount', { count }),
      format: (shown, capped) =>
        capped
          ? t('badgeOverflow', { count: shown })
          : t('badgeCount', { count: shown }),
    },
  }
}

// The search over everything, from the rail or with the keys.
function useSearchDialog() {
  const t = useMessages()
  // It stays there after the first time, so that it can close smoothly.
  const [state, setState] = useState<{
    open: boolean
    returnFocus: FormDialogProps['returnFocus']
  }>()
  const [page] = useState<NonNullable<FormDialogProps['returnFocus']>>({
    current: null,
  })
  function open(returnFocus?: FormDialogProps['returnFocus']) {
    setState((current) =>
      current?.open === true ? current : { open: true, returnFocus },
    )
  }
  const press = useEffectEvent(() => {
    open()
  })
  useEffect(() => onSearchKeys(press), [])
  const action: RailAction = {
    icon: 'Search',
    text: t('search'),
    keys: { text: t('searchKeys'), shortcut: 'Control+K Meta+K' },
    onPress: open,
  }
  return {
    action,
    page,
    dialog: {
      // Nothing is there before somebody opens it.
      used: state !== undefined,
      open: state?.open === true,
      returnFocus: state?.returnFocus,
      page,
      onClose: () => {
        setState((current) => current && { ...current, open: false })
      },
    },
  }
}

// Loads the search. If that fails, the page stays and the next try loads it again.
function SearchLayer({
  places,
  api,
  dialog: { used, open, returnFocus, page, onClose },
}: {
  places: Places
  api: Api
  dialog: ReturnType<typeof useSearchDialog>['dialog']
}) {
  const t = useMessages()
  const { show } = useToast()
  const [loaded, setLoaded] = useState<{
    SearchPart: Awaited<ReturnType<typeof bringSearch>>
  }>()
  const fail = useEffectEvent(() => {
    // Nobody asked for it yet.
    if (!open) return
    show({
      tone: 'destructive',
      title: t('searchFailed'),
      action: { label: t('reload'), onSelect: reload },
    })
    onClose()
  })
  const load = useEffectEvent(() => {
    if (loaded) return
    bringSearch().then(
      (SearchPart) => {
        setLoaded({ SearchPart })
      },
      () => {
        fail()
      },
    )
  })
  useEffect(() => {
    // It is there before somebody opens it.
    load()
  }, [])
  useEffect(() => {
    if (used && open) load()
  }, [used, open])
  return (
    loaded &&
    used && (
      <loaded.SearchPart
        places={places}
        api={api}
        open={open}
        returnFocus={returnFocus}
        page={page}
        onClose={onClose}
      />
    )
  )
}

// Everything around the pages of the product. It stays while the page changes.
export function Frame({
  api,
  person,
  look,
  onLookChange,
  onChangePassword,
  onSignOut,
}: FrameProps) {
  const t = useMessages()
  const { spaceId, projectId, recordId } = useParams({ strict: false })
  const { reading, inDirectory, recycling, beside } = useSpecialPage()
  const page = [
    // No place has a name with a slash.
    reading
      ? '/inbox'
      : inDirectory
        ? '/members'
        : recycling
          ? '/recycle-bin'
          : spaceId,
    projectId,
    beside ? '/' + beside : recordId,
  ].join('/')
  // On a small screen, the sidebar covers the page that it leads to.
  // It belongs to the page that opened it, also when the browser goes back.
  const [opener, setOpener] = useState<{ page: string; focus: object }>()
  function closeSidebar() {
    setOpener(undefined)
  }
  const links = useLinks(closeSidebar)
  if (opener && opener.page !== page) closeSidebar()
  const inboxItem = useInboxItem(api, links.inbox, reading)
  const [width, setWidth] = useState<number>()
  const places: Places = {
    api: api.spaces,
    links,
    onTitle: setTitle,
    sidebarButton: spaceId !== undefined && (
      <IconButton
        focusRequest={opener?.focus}
        icon="Rows3"
        label={t('shellOpen')}
        onClick={() => {
          setOpener({ page, focus: {} })
        }}
      />
    ),
  }
  const search = useSearchDialog()
  return (
    <Toaster labels={{ region: t('toastRegion'), close: t('toastDismiss') }}>
      <AppShell
        skipLabel={t('shellSkip')}
        mainRef={search.page}
        rail={
          <AppRail
            label={t('shellMain')}
            home={{ ...links.spaces, label: t('home') }}
            action={search.action}
            items={[
              inboxItem,
              {
                ...links.spaces,
                id: 'spaces',
                icon: 'LayoutGrid',
                text: t('shellSpaces'),
                current:
                  !reading &&
                  !inDirectory &&
                  (!recycling && spaceId === undefined ? true : 'ancestor'),
              },
              ...(person.tenantAdmin
                ? [
                    {
                      ...links.directory,
                      id: 'directory',
                      icon: 'User' as const,
                      text: t('directoryRail'),
                      current: inDirectory,
                    },
                  ]
                : []),
            ]}
            account={
              <Account
                person={person}
                look={look}
                onLookChange={onLookChange}
                onChangePassword={onChangePassword}
                onSignOut={onSignOut}
              />
            }
          />
        }
        sidebar={
          spaceId !== undefined && (
            <SpaceSidebar
              places={places}
              spaceId={spaceId}
              projectId={projectId}
              page={beside}
            />
          )
        }
        sidebarWidth={width}
        onSidebarWidthChange={setWidth}
        sidebarOpen={opener !== undefined}
        onSidebarOpenChange={closeSidebar}
        page={page}
        labels={{
          sidebar: t('shellSidebar'),
          resize: t('shellResize'),
          close: t('close'),
        }}
      >
        <FrameContext
          value={{
            places,
            api,
            me: person.memberId,
            tenantAdmin: person.tenantAdmin,
          }}
        >
          <Outlet />
        </FrameContext>
      </AppShell>
      <SearchLayer places={places} api={api} dialog={search.dialog} />
    </Toaster>
  )
}

function PlaceLoading() {
  const {
    places: { sidebarButton },
  } = useFrame()
  const title = usePageTitle('placesLoading')
  return (
    <>
      <PageHeader title={title} sidebarButton={sidebarButton} />
      <PlaceSkeleton label={title} />
    </>
  )
}

function ProjectMore({
  places,
  api,
  workspace: { project, role },
}: {
  places: Places
  api: Api
  workspace: Workspace
}) {
  const t = useMessages()
  const [trigger] = useState<NonNullable<MenuProps['triggerRef']>>({
    current: null,
  })
  const [state, setState] = useState<{ open: boolean }>()
  if (role !== 'admin') return null
  return (
    <>
      <Menu
        align="end"
        label={t('recycleMore')}
        triggerRef={trigger}
        trigger={{
          iconOnly: true,
          icon: 'Ellipsis',
          label: t('recycleMore'),
        }}
      >
        <MenuItem
          tone="destructive"
          onSelect={() => {
            setState({ open: true })
          }}
        >
          {t('recycleMove')}
        </MenuItem>
      </Menu>
      {state && (
        <Suspense fallback={null}>
          <RecycleProjectDialog
            places={places}
            api={api}
            project={project}
            open={state.open}
            returnFocus={trigger}
            onClose={() => {
              setState({ open: false })
            }}
            onClosed={() => {
              setState(undefined)
            }}
          />
        </Suspense>
      )}
    </>
  )
}

// The page at the address, inside the frame.
export function Page(): ReactNode {
  const t = useMessages()
  const { places, api, me, tenantAdmin } = useFrame()
  const { spaceId, projectId, recordId } = useParams({ strict: false })
  const { reading, inDirectory, recycling, beside } = useSpecialPage()
  if (reading)
    return (
      <Suspense fallback={<PlaceLoading />}>
        <InboxRoute places={places} api={api} me={me} />
      </Suspense>
    )
  if (inDirectory)
    return (
      <Suspense fallback={<PlaceLoading />}>
        <DirectoryRoute
          places={places}
          api={api}
          me={me}
          tenantAdmin={tenantAdmin}
        />
      </Suspense>
    )
  if (recycling)
    return (
      <Suspense fallback={<PlaceLoading />}>
        <RecycleBinRoute places={places} api={api} me={me} />
      </Suspense>
    )
  if (spaceId === undefined)
    return (
      <SpacesPage
        places={places}
        actions={(render) => (
          <NewSpace places={places} api={api}>
            {(placeActions) =>
              render({
                ...placeActions,
                header: (
                  <>
                    <Button
                      variant="secondary"
                      onClick={places.links.recycleBin.onFollow}
                    >
                      {t('recycleBin')}
                    </Button>
                    {placeActions.header}
                  </>
                ),
              })
            }
          </NewSpace>
        )}
      />
    )
  if (beside === 'members')
    return (
      <Suspense fallback={<PlaceLoading />}>
        <MembersRoute
          places={places}
          api={api}
          me={me}
          spaceId={spaceId}
          projectId={projectId}
        />
      </Suspense>
    )
  if (beside === 'settings')
    return (
      <Suspense fallback={<PlaceLoading />}>
        <SettingsRoute places={places} api={api} me={me} spaceId={spaceId} />
      </Suspense>
    )
  if (beside === 'audit')
    return (
      <Suspense fallback={<PlaceLoading />}>
        <AuditRoute places={places} api={api} me={me} spaceId={spaceId} />
      </Suspense>
    )
  if (beside === 'schedule')
    return (
      <Suspense fallback={<PlaceLoading />}>
        <ScheduleRoute
          key={spaceId}
          places={places}
          api={api}
          me={me}
          spaceId={spaceId}
        />
      </Suspense>
    )
  if (projectId !== undefined && recordId !== undefined)
    return (
      <Suspense fallback={<PlaceLoading />}>
        <RecordRoute
          key={recordId}
          places={places}
          api={api}
          me={me}
          spaceId={spaceId}
          projectId={projectId}
          recordId={recordId}
        />
      </Suspense>
    )
  return projectId === undefined ? (
    <SpacePage
      places={places}
      spaceId={spaceId}
      actions={(space, render) => (
        <NewProject key={space.id} places={places} api={api} space={space}>
          {render}
        </NewProject>
      )}
    />
  ) : (
    <ProjectPage
      places={places}
      spaceId={spaceId}
      projectId={projectId}
      actions={(workspace) => (
        <>
          <IconButton
            icon="User"
            label={t('members')}
            onClick={places.links.members(spaceId, projectId).onFollow}
          />
          <ProjectMore
            key={projectId}
            places={places}
            api={api}
            workspace={workspace}
          />
          <NewItem
            key={projectId}
            places={places}
            api={api}
            me={me}
            workspace={workspace}
          />
        </>
      )}
    />
  )
}

// A page that fails leaves the frame around it.
export function PageFailure({ error }: { error: unknown }): ReactNode {
  const {
    places: { sidebarButton },
  } = useFrame()
  const t = useMessages()
  const message = errorMessage(error)
  const title = usePageTitle('placesFailed')
  const [focus] = useState({})
  return (
    <>
      <PageHeader title={title} sidebarButton={sidebarButton} />
      <EmptyState
        level={2}
        icon="CircleAlert"
        alert
        title={t(message)}
        action={
          message === 'badLink'
            ? undefined
            : { label: t('reload'), onClick: reload, focusRequest: focus }
        }
      />
    </>
  )
}
