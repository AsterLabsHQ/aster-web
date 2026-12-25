import type { Places } from '@aster/spaces'
import type { NavTarget } from '@aster/ui'
import {
  useMatches,
  useRouter,
  type RegisteredRouter,
} from '@tanstack/react-router'

// The addresses that the router knows. `pages.tsx` says what each of them shows.
export type Address = Exclude<
  keyof RegisteredRouter['routesByPath'],
  '' | symbol | number
>
export type SpaceAddress = Extract<Address, `/s/$spaceId/${string}`> &
  Exclude<Address, `${string}$projectId${string}`>

export function useAddress() {
  const address = useMatches({
    select: (matches) => matches.at(-1)?.fullPath,
  })
  if (address === undefined) throw new Error('ADDRESS_MISSING')
  return address
}

export type AppLinks = Places['links'] & {
  readonly inbox: NavTarget
  readonly directory: NavTarget
  readonly recycleBin: NavTarget
  readonly projectMembers: (spaceId: string, projectId: string) => NavTarget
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
  return {
    inSpace,
    inbox: link(router.buildLocation({ to: '/inbox' })),
    directory: link(router.buildLocation({ to: '/members' })),
    spaces: link(router.buildLocation({ to: '/' })),
    recycleBin: link(router.buildLocation({ to: '/recycle-bin' })),
    space: (spaceId) =>
      link(router.buildLocation({ to: '/s/$spaceId', params: { spaceId } })),
    audit: (spaceId) => inSpace('/s/$spaceId/audit', spaceId),
    project: (spaceId, projectId) =>
      link(
        router.buildLocation({
          to: '/s/$spaceId/p/$projectId',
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
    record: (spaceId, projectId, recordId) =>
      link(
        router.buildLocation({
          to: '/s/$spaceId/p/$projectId/r/$recordId',
          params: { spaceId, projectId, recordId },
        }),
      ),
  }
}
