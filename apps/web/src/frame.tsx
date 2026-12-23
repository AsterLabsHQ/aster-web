import { useMessages } from '@aster/i18n'
import { reload, setTitle } from '@aster/platform/browser'
import {
  ProjectPage,
  SpacePage,
  SpaceSidebar,
  SpacesPage,
  type Places,
  type SpacesApi,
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
  Toaster,
  useToast,
  type NavTarget,
} from '@aster/ui'
import { Outlet, useParams, useRouter } from '@tanstack/react-router'
import { createContext, useContext, useState, type ReactNode } from 'react'
import type { Look } from './look'
import { errorMessage } from './policy'
import { usePageTitle } from './title'
import type { Access } from './composition'

export type FrameProps = {
  api: SpacesApi
  person: { readonly memberId: string; readonly name: string }
  look: Look
  onLookChange: (look: Look) => void
  onSignOut: Access['signOut']
}

const PlacesContext = createContext<Places | undefined>(undefined)
function usePlaces() {
  const places = useContext(PlacesContext)
  if (!places) throw new Error('FRAME_MISSING')
  return places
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
  const { spaceId, projectId } = useParams({ strict: false })
  const page = [spaceId, projectId].join('/')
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
    api,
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
        <PlacesContext value={places}>
          <Outlet />
        </PlacesContext>
      </AppShell>
    </Toaster>
  )
}

// The page at the address, inside the frame.
export function Page(): ReactNode {
  const places = usePlaces()
  const { spaceId, projectId } = useParams({ strict: false })
  if (spaceId === undefined) return <SpacesPage places={places} />
  return projectId === undefined ? (
    <SpacePage places={places} spaceId={spaceId} />
  ) : (
    <ProjectPage places={places} spaceId={spaceId} projectId={projectId} />
  )
}

// A page that fails leaves the frame around it.
export function PageFailure({ error }: { error: unknown }): ReactNode {
  const { sidebarButton } = usePlaces()
  const t = useMessages()
  const message = errorMessage(error)
  const title = usePageTitle('placesFailed')
  return (
    <>
      <PageHeader title={title} sidebarButton={sidebarButton} />
      <EmptyState
        level={2}
        icon="CircleAlert"
        title={t(message)}
        action={
          message === 'badLink'
            ? undefined
            : { label: t('reload'), onClick: reload }
        }
      />
    </>
  )
}
