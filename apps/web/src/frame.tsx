import { useMessages } from '@aster/i18n'
import { setTitle } from '@aster/platform/browser'
import { SpaceSidebar } from '@aster/spaces'
import { AppRail, AppShell, IconButton, Toaster } from '@aster/ui'
import { Outlet, useMatches, useParams } from '@tanstack/react-router'
import { useState } from 'react'
import { Account, type AccountProps } from './account'
import { useAddress, useLinks } from './addresses'
import type { Api } from './composition'
import { pageAt, railOf } from './pages'
import { useRailItems } from './rail'
import { SearchLayer, useSearchDialog } from './search-layer'
import { useSpaceMenu } from './space-menu'
import { FrameContext, type Surroundings } from './surroundings'

export { PageFailure } from './page-states'
export { Page } from './pages'

export type FrameProps = AccountProps & { api: Api }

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
  const { spaceId, projectId } = useParams({ strict: false })
  const at = pageAt(useAddress())
  const page = useMatches({ select: (matches) => matches.at(-1)?.pathname })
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
    current: railOf(at),
  })
  const menuOf = useSpaceMenu(links)
  const surroundings: Surroundings = {
    api,
    me: person.memberId,
    tenantAdmin: person.tenantAdmin,
    places: {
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
              places={surroundings.places}
              spaceId={spaceId}
              menu={menuOf(spaceId)}
              project={
                projectId === undefined
                  ? undefined
                  : {
                      id: projectId,
                      beside: at.of === 'project' && at.beside === true,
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
          <Outlet />
        </FrameContext>
      </AppShell>
      <SearchLayer
        places={surroundings.places}
        api={api}
        dialog={search.dialog}
      />
    </Toaster>
  )
}
