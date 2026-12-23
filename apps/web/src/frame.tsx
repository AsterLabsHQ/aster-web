import { useMessages } from '@aster/i18n'
import { reload, setTitle } from '@aster/platform/browser'
import {
  ProjectPage,
  SpacePage,
  SpaceSidebar,
  SpacesPage,
  type Places,
} from '@aster/spaces'
import {
  AccountMenu,
  AppRail,
  AppShell,
  EmptyState,
  IconButton,
  MenuCheckboxItem,
  MenuItem,
  MenuSeparator,
  PageHeader,
  PlaceSkeleton,
  Toaster,
  useToast,
  type NavTarget,
} from '@aster/ui'
import { Outlet, useParams, useRouter } from '@tanstack/react-router'
import {
  Suspense,
  createContext,
  lazy,
  useContext,
  useState,
  type ReactNode,
} from 'react'
import type { Look } from './look'
import { AssetLoadFailure, errorMessage } from './policy'
import { usePageTitle } from './title'
import type { Access, Api } from './composition'

// The page of a work item brings the reader of Markdown with it.
// React keeps a failed import for ever, so the next visit gets a new one.
function recordPart() {
  return lazy(async () => {
    try {
      return { default: (await import('./record')).RecordRoute }
    } catch {
      RecordRoute = recordPart()
      throw new AssetLoadFailure()
    }
  })
}
let RecordRoute = recordPart()

export type FrameProps = {
  api: Api
  person: { readonly memberId: string; readonly name: string }
  look: Look
  onLookChange: (look: Look) => void
  onSignOut: Access['signOut']
}

type Surroundings = {
  readonly places: Places
  readonly records: Api['records']
  readonly me: string
}
const FrameContext = createContext<Surroundings | undefined>(undefined)
function useFrame() {
  const frame = useContext(FrameContext)
  if (!frame) throw new Error('FRAME_MISSING')
  return frame
}

function useLinks(onFollowed: () => void): Places['links'] {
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
    spaces: link(router.buildLocation({ to: '/' })),
    space: (spaceId) =>
      link(router.buildLocation({ to: '/s/$spaceId', params: { spaceId } })),
    project: (spaceId, projectId) =>
      link(
        router.buildLocation({
          to: '/s/$spaceId/p/$projectId',
          params: { spaceId, projectId },
        }),
      ),
  }
}

function Account({
  person,
  look,
  onLookChange,
  onSignOut,
}: Omit<FrameProps, 'api'>) {
  const t = useMessages()
  const { show } = useToast()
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
    <AccountMenu name={person.name} memberId={person.memberId}>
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
      <MenuItem
        icon="LogOut"
        onSelect={() => {
          void signOut()
        }}
      >
        {t('signOut')}
      </MenuItem>
    </AccountMenu>
  )
}

// Everything around the pages of the product. It stays while the page changes.
export function Frame({
  api,
  person,
  look,
  onLookChange,
  onSignOut,
}: FrameProps) {
  const t = useMessages()
  const { spaceId, projectId, recordId } = useParams({ strict: false })
  const page = [spaceId, projectId, recordId].join('/')
  // On a small screen, the sidebar covers the page that it leads to.
  // It belongs to the page that opened it, also when the browser goes back.
  const [opener, setOpener] = useState<{ page: string; focus: object }>()
  function closeSidebar() {
    setOpener(undefined)
  }
  const links = useLinks(closeSidebar)
  if (opener && opener.page !== page) closeSidebar()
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
  return (
    <Toaster labels={{ region: t('toastRegion'), close: t('toastDismiss') }}>
      <AppShell
        skipLabel={t('shellSkip')}
        rail={
          <AppRail
            label={t('shellMain')}
            home={{ ...links.spaces, label: t('home') }}
            items={[
              {
                ...links.spaces,
                id: 'spaces',
                icon: 'LayoutGrid',
                text: t('shellSpaces'),
                current: spaceId === undefined || 'ancestor',
              },
            ]}
            account={
              <Account
                person={person}
                look={look}
                onLookChange={onLookChange}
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
          value={{ places, records: api.records, me: person.memberId }}
        >
          <Outlet />
        </FrameContext>
      </AppShell>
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

// The page at the address, inside the frame.
export function Page(): ReactNode {
  const { places, records, me } = useFrame()
  const { spaceId, projectId, recordId } = useParams({ strict: false })
  if (spaceId === undefined) return <SpacesPage places={places} />
  if (projectId !== undefined && recordId !== undefined)
    return (
      <Suspense fallback={<PlaceLoading />}>
        <RecordRoute
          key={recordId}
          places={places}
          records={records}
          me={me}
          spaceId={spaceId}
          projectId={projectId}
          recordId={recordId}
        />
      </Suspense>
    )
  return projectId === undefined ? (
    <SpacePage places={places} spaceId={spaceId} />
  ) : (
    <ProjectPage places={places} spaceId={spaceId} projectId={projectId} />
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
