import type { Places } from '@aster/spaces'
import type { NavTarget } from '@aster/ui'
import {
  useMatches,
  useRouter,
  type RegisteredRouter,
} from '@tanstack/react-router'

// The addresses that the router knows. `pages.tsx` says what each of them shows.
export const moduleAddress = '/s/$spaceId/p/$projectId/m/$moduleId'
export const panoramaAddress = '/views/$viewId'
export const viewAddress = '/s/$spaceId/p/$projectId/v/$viewId'

export type Address = Exclude<
  keyof RegisteredRouter['routesByPath'],
  '' | symbol | number
>
// What an address names, such as a space and one of its projects.
export type PlaceAt<At extends string> =
  At extends `${string}$${infer Name}/${infer Rest}`
    ? Readonly<Record<Name, string>> & PlaceAt<Rest>
    : At extends `${string}$${infer Name}`
      ? Readonly<Record<Name, string>>
      : unknown
// The pages of a space that need nothing but the space.
export type SpaceAddress = Exclude<
  Extract<Address, `/s/$spaceId/${string}`>,
  `/s/$spaceId/${string}$${string}`
>

export function useAddress() {
  const address = useMatches({
    select: (matches) => matches.at(-1)?.fullPath,
  })
  if (address === undefined) throw new Error('ADDRESS_MISSING')
  return address
}

export const usePath = () =>
  useMatches({ select: (matches) => matches.at(-1)?.pathname })

export type AppLinks = Places['links'] & {
  readonly panoramas: NavTarget
  readonly panorama: (viewId: string) => NavTarget
  readonly inbox: NavTarget
  readonly projectAccess: (projectId: string, review: boolean) => NavTarget
  readonly spaceMembers: (spaceId: string) => NavTarget
  readonly personal: (section?: string) => NavTarget
  readonly organization: (section?: string) => NavTarget
  readonly myWork: NavTarget
  readonly myTime: NavTarget
  readonly directory: NavTarget
  readonly recycleBin: NavTarget
  readonly projectArchive: (spaceId: string, projectId: string) => NavTarget
  readonly projectMembers: (spaceId: string, projectId: string) => NavTarget
  readonly projectSprints: (spaceId: string, projectId: string) => NavTarget
  readonly projectBoards: (spaceId: string, projectId: string) => NavTarget
  readonly projectBoard: (
    spaceId: string,
    projectId: string,
    boardId: string,
  ) => NavTarget
  readonly projectSprint: (
    spaceId: string,
    projectId: string,
    sprintId: string,
  ) => NavTarget
  readonly projectSettings: (
    spaceId: string,
    projectId: string,
    section?: string,
  ) => NavTarget
  // A page of a space beside its first one.
  readonly inSpace: (address: SpaceAddress, spaceId: string) => NavTarget
}

export function useLinks(onFollowed: () => void): AppLinks {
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
  const inSpace: AppLinks['inSpace'] = (to, spaceId) =>
    link(router.buildLocation({ to, params: { spaceId } }))
  const settings = (to: '/settings' | '/organization', section?: string) =>
    link(
      router.buildLocation({
        to,
        search: { ...(section !== undefined && { section }) },
      }),
    )
  return {
    inSpace,
    panoramas: link(router.buildLocation({ to: '/views' })),
    panorama: (viewId) =>
      link(
        router.buildLocation({
          to: panoramaAddress,
          params: { viewId },
          search: {},
        }),
      ),
    inbox: link(router.buildLocation({ to: '/inbox' })),
    projectAccess: (projectId, review) =>
      link(
        router.buildLocation({
          to: review ? '/p/$projectId/members' : '/p/$projectId',
          params: { projectId },
        }),
      ),
    personal: (section) => settings('/settings', section),
    organization: (section) => settings('/organization', section),
    myWork: link(router.buildLocation({ to: '/my-work' })),
    myTime: link(router.buildLocation({ to: '/my-work/time' })),
    directory: link(router.buildLocation({ to: '/members' })),
    spaces: link(router.buildLocation({ to: '/' })),
    recycleBin: link(router.buildLocation({ to: '/recycle-bin' })),
    space: (spaceId) =>
      link(router.buildLocation({ to: '/s/$spaceId', params: { spaceId } })),
    audit: (spaceId) => inSpace('/s/$spaceId/audit', spaceId),
    spaceMembers: (spaceId) => inSpace('/s/$spaceId/members', spaceId),
    project: (spaceId, projectId) =>
      link(
        router.buildLocation({
          to: '/s/$spaceId/p/$projectId',
          params: { spaceId, projectId },
        }),
      ),
    projectArchive: (spaceId, projectId) =>
      link(
        router.buildLocation({
          to: '/s/$spaceId/p/$projectId/archive',
          params: { spaceId, projectId },
        }),
      ),
    projectMembers: (spaceId, projectId) =>
      link(
        router.buildLocation({
          to: '/s/$spaceId/p/$projectId/members',
          params: { spaceId, projectId },
        }),
      ),
    projectBoards: (spaceId, projectId) =>
      link(
        router.buildLocation({
          to: '/s/$spaceId/p/$projectId/boards',
          params: { spaceId, projectId },
        }),
      ),
    projectBoard: (spaceId, projectId, boardId) =>
      link(
        router.buildLocation({
          to: '/s/$spaceId/p/$projectId/boards/$boardId',
          params: { spaceId, projectId, boardId },
        }),
      ),
    projectSprints: (spaceId, projectId) =>
      link(
        router.buildLocation({
          to: '/s/$spaceId/p/$projectId/sprints',
          params: { spaceId, projectId },
        }),
      ),
    projectSprint: (spaceId, projectId, sprintId) =>
      link(
        router.buildLocation({
          to: '/s/$spaceId/p/$projectId/sprints/$sprintId',
          params: { spaceId, projectId, sprintId },
        }),
      ),
    projectSettings: (spaceId, projectId, section) =>
      link(
        router.buildLocation({
          to: '/s/$spaceId/p/$projectId/settings',
          params: { spaceId, projectId },
          search: { ...(section !== undefined && { section }) },
        }),
      ),
    module: (spaceId, projectId, moduleId) =>
      link(
        router.buildLocation({
          to: moduleAddress,
          params: { spaceId, projectId, moduleId },
        }),
      ),
    record: (spaceId, projectId, recordId) =>
      link(
        router.buildLocation({
          to: '/s/$spaceId/p/$projectId/r/$recordId',
          params: { spaceId, projectId, recordId },
        }),
      ),
  }
}
