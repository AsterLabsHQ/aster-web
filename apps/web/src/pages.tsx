import { useParams } from '@tanstack/react-router'
import type { ComponentType, ReactNode } from 'react'
import { useAddress, type Address, type SpaceAddress } from './addresses'
import { PlaceLoading } from './page-states'
import { part } from './part'
import { ProjectRoute, SpaceRoute, SpacesRoute } from './place-routes'
import type { RailEntry } from './rail'
import type { OfProject, OfRecord, OfSpace } from './surroundings'

type Entry<Of extends string, Place> = {
  readonly of: Of
  readonly Page: ComponentType<{ place: Place }>
}
type OrganizationPage = Entry<'organization', undefined> & {
  // The entry of the rail that it belongs to. `below`: that entry leads to another page.
  readonly rail: { readonly entry: RailEntry; readonly below?: true }
}
type SpacePage = Entry<'space', OfSpace> & {
  // The page whose entry in the sidebar leads here.
  readonly under?: SpaceAddress
}
type ProjectPage = Entry<'project', OfProject> & {
  // It stands beside the first page of its project.
  readonly beside?: true
}
type RecordPage = Entry<'record', OfRecord>

type PageOf<At extends Address> = At extends `${string}/$recordId`
  ? RecordPage
  : At extends `${string}/$projectId${string}`
    ? ProjectPage
    : At extends `${string}/$spaceId${string}`
      ? SpacePage
      : OrganizationPage

// Shows the frame of a page until the page is there.
function later<Place>(
  bring: () => Promise<ComponentType<{ place: Place }>>,
): ComponentType<{ place: Place }> {
  const Later = part(bring)
  return function LaterPage({ place }) {
    return (
      <Later waiting={<PlaceLoading />}>
        {(Loaded) => <Loaded place={place} />}
      </Later>
    )
  }
}

// Every page of the product. An address without a page does not compile. The entries of
// the rail are in `rail.tsx`, those of the sidebar in `space-menu.tsx`.
const pages: { readonly [At in Address]: PageOf<At> } = {
  '/': { of: 'organization', Page: SpacesRoute, rail: { entry: 'spaces' } },
  '/inbox': {
    of: 'organization',
    // The rail shows only how many messages wait.
    Page: later(async () => (await import('./inbox')).InboxRoute),
    rail: { entry: 'inbox' },
  },
  '/members': {
    of: 'organization',
    Page: later(async () => (await import('./directory')).DirectoryRoute),
    rail: { entry: 'directory' },
  },
  '/recycle-bin': {
    of: 'organization',
    Page: later(async () => (await import('./recycle-bin')).RecycleBinRoute),
    rail: { entry: 'spaces', below: true },
  },
  '/s/$spaceId': { of: 'space', Page: SpaceRoute },
  '/s/$spaceId/schedule': {
    of: 'space',
    Page: later(async () => (await import('./schedule')).ScheduleRoute),
  },
  '/s/$spaceId/members': {
    of: 'space',
    Page: later(async () => (await import('./members')).SpaceMembersRoute),
  },
  '/s/$spaceId/settings': {
    of: 'space',
    Page: later(async () => (await import('./settings')).SettingsRoute),
  },
  '/s/$spaceId/audit': {
    of: 'space',
    Page: later(async () => (await import('./audit')).AuditRoute),
    under: '/s/$spaceId/settings',
  },
  '/s/$spaceId/p/$projectId': { of: 'project', Page: ProjectRoute },
  '/s/$spaceId/p/$projectId/members': {
    of: 'project',
    Page: later(async () => (await import('./members')).ProjectMembersRoute),
    beside: true,
  },
  // Until the pages of views exist, the address of a view shows its project.
  '/s/$spaceId/p/$projectId/v/$viewId': { of: 'project', Page: ProjectRoute },
  '/s/$spaceId/p/$projectId/r/$recordId': {
    of: 'record',
    // The page of a work item brings the reader of Markdown with it.
    Page: later(async () => (await import('./record')).RecordRoute),
  },
}

const byAddress = new Map(Object.entries(pages))
export function pageAt(address: Address) {
  const page = byAddress.get(address)
  if (!page) throw new Error('PAGE_MISSING')
  return page
}

// The pages of a space lead back to the list of all spaces.
export const railOf = (
  page: ReturnType<typeof pageAt>,
): OrganizationPage['rail'] =>
  page.of === 'organization' ? page.rail : { entry: 'spaces', below: true }

// The page at the address, inside the frame. Another place starts anew.
export function Page(): ReactNode {
  const { spaceId, projectId, recordId } = useParams({ strict: false })
  const page = pageAt(useAddress())
  if (page.of === 'organization') return <page.Page place={undefined} />
  if (spaceId === undefined) throw new Error('SPACE_MISSING')
  if (page.of === 'space')
    return <page.Page key={spaceId} place={{ spaceId }} />
  if (projectId === undefined) throw new Error('PROJECT_MISSING')
  if (page.of === 'project')
    return <page.Page key={projectId} place={{ spaceId, projectId }} />
  if (recordId === undefined) throw new Error('RECORD_MISSING')
  return <page.Page key={recordId} place={{ spaceId, projectId, recordId }} />
}
