import { useUnread } from '@aster/inbox'
import { useMessages } from '@aster/i18n/web'
import type { NavTarget, RailItem } from '@aster/ui'
import type { AppLinks } from './addresses'
import type { Api } from './composition'

// The entries of the rail. Each page belongs to one of them.
export type RailEntry =
  'inbox' | 'panoramas' | 'myWork' | 'spaces' | 'directory' | 'account'

type Current = NonNullable<RailItem['current']>

// The entry of the inbox in the rail, with how many messages wait.
function useInboxItem(
  { unread }: Api,
  to: NavTarget,
  current: Current,
): RailItem {
  const t = useMessages()
  const count = useUnread(unread) ?? 0
  return {
    ...to,
    id: 'inbox',
    icon: 'Inbox',
    text: t('inbox'),
    current,
    unread: {
      count,
      label: t('inboxCount', { count }),
      format: (shown, capped) =>
        capped
          ? t('badgeOverflow', { count: shown })
          : t('badgeCount', { count: shown }),
    },
  }
}

export function useRailItems({
  api,
  links,
  tenantAdmin,
  // The pages of a space lead back to the list of all spaces.
  current = { entry: 'spaces', below: true },
}: {
  api: Api
  links: AppLinks
  tenantAdmin: boolean
  current: { readonly entry: RailEntry; readonly below?: true } | undefined
}): readonly RailItem[] {
  const t = useMessages()
  const at = (entry: RailEntry): Current =>
    current.entry === entry && (current.below ? 'ancestor' : true)
  return [
    useInboxItem(api, links.inbox, at('inbox')),
    {
      ...links.myWork,
      id: 'myWork',
      icon: 'SquareCheck',
      text: t('shellWork'),
      current: at('myWork'),
    },
    {
      ...links.panoramas,
      id: 'panoramas',
      icon: 'Layers',
      text: t('railPanoramas'),
      current: at('panoramas'),
    },
    {
      ...links.spaces,
      id: 'spaces',
      icon: 'LayoutGrid',
      text: t('shellSpaces'),
      current: at('spaces'),
    },
    ...(tenantAdmin
      ? [
          {
            ...links.directory,
            id: 'directory',
            icon: 'User' as const,
            text: t('directoryRail'),
            current: at('directory'),
          },
        ]
      : []),
  ]
}
