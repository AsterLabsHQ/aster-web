import { useMessages } from '@aster/i18n/web'
import type { SpaceMenuItem } from '@aster/spaces'
import { Calendar, Layers, Link, Settings, User } from '@aster/ui/icons'
import type { ReactNode } from 'react'
import { useAddress, type AppLinks, type SpaceAddress } from './addresses'
import { pageAt } from './pages'

type Entry = {
  readonly address: SpaceAddress
  readonly mark: ReactNode
  readonly text: (t: ReturnType<typeof useMessages>) => string
  // Only administrators of the space see it.
  readonly admin?: true
}

// The entries of the sidebar above the projects of a space, in their order.
const entries: readonly Entry[] = [
  {
    address: '/s/$spaceId/schedule',
    mark: <Calendar size="sm" />,
    text: (t) => t('timelinePeopleTitle'),
  },
  {
    address: '/s/$spaceId/members',
    mark: <User size="sm" />,
    text: (t) => t('members'),
  },
  {
    address: '/s/$spaceId/groups',
    mark: <Layers size="sm" />,
    text: (t) => t('spaceGroups'),
    admin: true,
  },
  {
    address: '/s/$spaceId/channels',
    mark: <Link size="sm" />,
    text: (t) => t('spaceChannels'),
    admin: true,
  },
  {
    address: '/s/$spaceId/settings',
    mark: <Settings size="sm" />,
    text: (t) => t('settings'),
    admin: true,
  },
]

export function useSpaceMenu(links: AppLinks) {
  const t = useMessages()
  const at = useAddress()
  const { under } = pageAt(at)
  return (spaceId: string): readonly SpaceMenuItem[] =>
    entries.map(({ address, mark, text, admin = false }) => ({
      ...links.inSpace(address, spaceId),
      id: address,
      mark,
      text: text(t),
      admin,
      current: address === at || (address === under && 'ancestor'),
    }))
}
