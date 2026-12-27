import { useMessages } from '@aster/i18n/web'
import type { Principal } from '@aster/platform'
import { setTitle } from '@aster/platform/browser'
import { SpaceSidebar } from '@aster/spaces'
import { AppRail, AppShell, ErrorMessage, IconButton, Toaster } from '@aster/ui'
import { Outlet, useParams } from '@tanstack/react-router'
import { Fragment, useEffect, useState, type ReactNode } from 'react'
import { Account } from './account'
import { useAddress, useLinks, usePath } from './addresses'
import type { Access, Api } from './composition'
import { accessPage, pageAt } from './pages'
import { useRailItems } from './rail'
import { SearchLayer, useSearchDialog } from './search-layer'
import { useSpaceMenu } from './space-menu'
import { FrameContext, type Surroundings } from './surroundings'

export { PageFailure } from './page-states'
export { Page } from './pages'

type FrameProps = {
  api: Api
  person: Principal
  signInError: string | undefined
  onChangePassword: Access['changePassword']
  onSignOut: Access['signOut']
}

// Everything around the pages of the product. It stays while the page changes.
export function Frame({
  api,
  person,
  signInError,
  onChangePassword,
  onSignOut,
}: FrameProps) {
  const t = useMessages()
  const [expiring, setExpiring] = useState(false)
  const [beside, setBeside] = useState<
    readonly { id: string; node: ReactNode }[]
  >([])
  useEffect(() => api.maintain(setExpiring), [api])
  const { spaceId, projectId } = useParams({ strict: false })
  const at = pageAt(useAddress())
  const page = usePath()
  // On a small screen, the sidebar covers the page that it leads to.
  // It belongs to the page that opened it, also when the browser goes back.
  const [opener, setOpener] = useState<{
    page: typeof page
    focus: object
  }>()
  function closeSidebar() {
    setOpener(undefined)
  }
  const links = useLinks(closeSidebar)
  if (opener && opener.page !== page) closeSidebar()
  const [width, setWidth] = useState<number>()
  const search = useSearchDialog()
  const items = useRailItems({
    api,
    links,
    tenantAdmin: person.tenantAdmin,
    current: at.rail,
  })
  const menuOf = useSpaceMenu(links)
  const surroundings: Surroundings = {
    runBeside(id, render) {
      const node = render(() => {
        setBeside((current) => current.filter((entry) => entry.id !== id))
      })
      setBeside((current) => [...current, { id, node }])
    },
    api,
    me: person.memberId,
    login: person.login,
    changePassword:
      person.canChangePassword === true ? onChangePassword : undefined,
    signInError,
    tenantAdmin: person.tenantAdmin,
    places: {
      access: accessPage,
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
    },
  }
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
            items={items}
            account={
              <Account
                person={person}
                onSettings={links.personal().onFollow}
                onOrganization={links.organization().onFollow}
                onSignOut={onSignOut}
              />
            }
          />
        }
        sidebar={
          spaceId !== undefined && (
            <SpaceSidebar
              places={surroundings.places}
              spaceId={spaceId}
              menu={menuOf(spaceId)}
              project={
                projectId === undefined
                  ? undefined
                  : {
                      id: projectId,
                      first: at.first === true,
                    }
              }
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
        <FrameContext value={surroundings}>
          {expiring && <ErrorMessage>{t('sessionExpiring')}</ErrorMessage>}
          <Outlet />
        </FrameContext>
      </AppShell>
      <SearchLayer
        places={surroundings.places}
        api={api}
        dialog={search.dialog}
      />
      {beside.map(({ id, node }) => (
        <Fragment key={id}>{node}</Fragment>
      ))}
    </Toaster>
  )
}
