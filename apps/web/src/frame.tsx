import { useMessages } from '@aster/i18n'
import { setTitle } from '@aster/platform/browser'
import {
  ProjectPage as Project,
  SpacePage as Space,
  SpaceSidebar,
  SpacesPage as Spaces,
  type Places,
  type SpacesApi,
} from '@aster/spaces'
import {
  AccountMenu,
  AppRail,
  AppShell,
  IconButton,
  MenuCheckboxItem,
  MenuItem,
  MenuSeparator,
  Toaster,
  useToast,
  type NavTarget,
} from '@aster/ui'
import { Outlet, useParams, useRouter } from '@tanstack/react-router'
import { createContext, useContext, useState } from 'react'
import type { Look } from './look'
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
  const [leaving, setLeaving] = useState(false)
  async function signOut() {
    if (leaving) return
    setLeaving(true)
    if (await onSignOut()) return
    setLeaving(false)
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
  const [open, setOpen] = useState(false)
  // On a small screen, the sidebar covers the page that it leads to.
  function closeSidebar() {
    setOpen(false)
  }
  const links = useLinks(closeSidebar)
  const { spaceId, projectId } = useParams({ strict: false })
  const [width, setWidth] = useState<number>()
  const [focus, setFocus] = useState<object>()
  const places: Places = {
    api,
    links,
    onTitle: setTitle,
    sidebarButton: spaceId !== undefined && (
      <IconButton
        focusRequest={focus}
        icon="Rows3"
        label={t('shellOpen')}
        onClick={() => {
          setFocus({})
          setOpen(true)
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
        sidebarOpen={open}
        onSidebarOpenChange={setOpen}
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

export function SpacesPage() {
  return <Spaces places={usePlaces()} />
}
export function SpacePage({ spaceId }: { spaceId: string }) {
  return <Space places={usePlaces()} spaceId={spaceId} />
}
export function ProjectPage({
  spaceId,
  projectId,
}: {
  spaceId: string
  projectId: string
}) {
  return (
    <Project places={usePlaces()} spaceId={spaceId} projectId={projectId} />
  )
}
