import { useParams } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import {
  useAddress,
  usePath,
  moduleAddress,
  panoramaAddress,
  viewAddress,
  type Address,
  type PlaceAt,
  type SpaceAddress,
} from './addresses'
import { PlaceLoading } from './page-states'
import { part } from './part'
import { ProjectRoute, SpaceRoute, SpacesRoute } from './place-routes'
import type { RailEntry } from './rail'

type PageComponent<Place> = (props: { place: Place }) => ReactNode
type Entry<Place> = {
  // It takes what its address names.
  readonly Page: PageComponent<Place>
}
type OrganizationPage = {
  // The entry of the rail that it belongs to. `below`: that entry leads to another page.
  readonly rail: { readonly entry: RailEntry; readonly below?: true }
}
type SpacePage = {
  // The page whose entry in the sidebar leads here.
  readonly under?: SpaceAddress
}
type ProjectPage = {
  // The entry of the project in the sidebar leads here. The other pages stand below it.
  readonly first?: true
}

type PageAt<At extends Address> = Entry<PlaceAt<At>> &
  (At extends `/s/$spaceId/p/$projectId${string}`
    ? ProjectPage
    : At extends `/s/$spaceId${string}`
      ? SpacePage
      : OrganizationPage)

// Shows the frame of a page until the page is there.
function later<Place>(
  bring: () => Promise<PageComponent<Place>>,
): PageComponent<Place> {
  const Later = part(bring)
  return function LaterPage({ place }) {
    return (
      <Later waiting={<PlaceLoading />}>
        {(Loaded) => <Loaded place={place} />}
      </Later>
    )
  }
}

const Members = later(async () => (await import('./members')).MembersRoute)
const Request = later(async () => (await import('./access')).AccessRoute)
export const accessPage = (place: Parameters<typeof Request>[0]['place']) => (
  <Request place={place} />
)
const List = later(async () => (await import('./list')).ListRoute)

// Every page of the product. An address without a page does not compile. The entries of
// the rail are in `rail.tsx`, those of the sidebar in `space-menu.tsx`.
const pages: { readonly [At in Address]: PageAt<At> } = {
  '/': { Page: SpacesRoute, rail: { entry: 'spaces' } },
  '/p/$projectId': {
    Page: ProjectRoute,
    rail: { entry: 'spaces', below: true },
  },
  '/p/$projectId/members': {
    Page: Members,
    rail: { entry: 'spaces', below: true },
  },
  '/settings': {
    Page: later(async () => (await import('./personal')).PersonalRoute),
    rail: { entry: 'account' },
  },
  '/organization': {
    Page: later(async () => (await import('./organization')).OrganizationRoute),
    rail: { entry: 'account' },
  },
  '/inbox': {
    // The rail shows only how many messages wait.
    Page: later(async () => (await import('./inbox')).InboxRoute),
    rail: { entry: 'inbox' },
  },
  '/my-work': {
    Page: later(async () => (await import('./my-work')).MyWorkRoute),
    rail: { entry: 'myWork' },
  },
  '/views': {
    Page: later(async () => (await import('./panoramas')).ViewsRoute),
    rail: { entry: 'panoramas' },
  },
  [panoramaAddress]: {
    Page: later(async () => (await import('./panoramas')).PanoramaRoute),
    rail: { entry: 'panoramas', below: true },
  },
  '/my-work/time': {
    Page: later(async () => (await import('./my-time')).MyTimeRoute),
    rail: { entry: 'myWork', below: true },
  },
  '/members': {
    Page: later(async () => (await import('./directory')).DirectoryRoute),
    rail: { entry: 'directory' },
  },
  '/recycle-bin': {
    Page: later(async () => (await import('./recycle-bin')).RecycleBinRoute),
    rail: { entry: 'spaces', below: true },
  },
  '/s/$spaceId': { Page: SpaceRoute },
  '/s/$spaceId/schedule': {
    Page: later(async () => (await import('./schedule')).ScheduleRoute),
  },
  '/s/$spaceId/members': {
    Page: Members,
  },
  '/s/$spaceId/groups': {
    Page: later(async () => (await import('./groups')).GroupsRoute),
  },
  '/s/$spaceId/channels': {
    Page: later(async () => (await import('./channels')).ChannelsRoute),
  },
  '/s/$spaceId/settings': {
    Page: later(async () => (await import('./settings')).SettingsRoute),
  },
  '/s/$spaceId/audit': {
    Page: later(async () => (await import('./audit')).AuditRoute),
    under: '/s/$spaceId/settings',
  },
  '/s/$spaceId/p/$projectId': { Page: ProjectRoute, first: true },
  '/s/$spaceId/p/$projectId/archive': {
    Page: later(async () => (await import('./archive')).ArchiveRoute),
  },
  '/s/$spaceId/p/$projectId/members': {
    Page: Members,
  },
  '/s/$spaceId/p/$projectId/sprints': {
    Page: later(async () => (await import('./sprints')).SprintsRoute),
  },
  '/s/$spaceId/p/$projectId/boards': {
    Page: later(async () => (await import('./metrics')).BoardsRoute),
  },
  '/s/$spaceId/p/$projectId/boards/$boardId': {
    Page: later(async () => (await import('./metrics')).BoardRoute),
  },
  '/s/$spaceId/p/$projectId/sprints/$sprintId': {
    Page: later(async () => (await import('./sprints')).SprintRoute),
  },
  '/s/$spaceId/p/$projectId/settings': {
    Page: later(
      async () => (await import('./project-settings')).ProjectSettingsRoute,
    ),
  },
  [moduleAddress]: { Page: List },
  [viewAddress]: { Page: List },
  '/s/$spaceId/p/$projectId/r/$recordId': {
    // The page of a work item brings the reader of Markdown with it.
    Page: later(async () => (await import('./record')).RecordRoute),
  },
}

// Every name in the addresses. A page reads only those of its own.
type AnyPlace = {
  readonly [Name in keyof ReturnType<typeof useNames>]-?: string
}
type AnyPage = Entry<AnyPlace> &
  Partial<OrganizationPage & SpacePage & ProjectPage>
const byAddress = new Map<string, AnyPage>(Object.entries(pages))
export function pageAt(address: Address) {
  const page = byAddress.get(address)
  if (!page) throw new Error('PAGE_MISSING')
  return page
}

const useNames = () => useParams({ strict: false })

// The page at the address, inside the frame. Another address starts anew.
export function Page(): ReactNode {
  const { Page: Shown } = pageAt(useAddress())
  const path = usePath()
  // The router matched the address, so all of its names are there.
  const place = useNames() as AnyPlace
  return <Shown key={path} place={place} />
}
