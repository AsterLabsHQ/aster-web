import { useMessages } from '@aster/i18n/web'
import { PlacePage, ready } from '@aster/spaces'
import { ItemPanel, PageBody, PageSections, PlaceSkeleton } from '@aster/ui'
import { Eye, Inbox, User } from '@aster/ui/icons'
import { useSearch } from '@tanstack/react-router'
import { PageFailure } from './page-states'
import { BadSection } from './policy'
import { part } from './part'
import { useFrame } from './surroundings'

// The order of the links is the order here. The first entry owns the bare address.
const sections = [
  {
    id: 'notifications',
    name: 'personalNotifications',
    Icon: Inbox,
    Part: part(
      async () =>
        (await import('./personal-notifications')).PersonalNotifications,
    ),
  },
  {
    id: 'security',
    name: 'personalSecurity',
    Icon: User,
    Part: part(
      async () => (await import('./personal-security')).PersonalSecurity,
    ),
  },
  {
    id: 'appearance',
    name: 'personalAppearance',
    Icon: Eye,
    Part: part(
      async () => (await import('./personal-appearance')).PersonalAppearance,
    ),
  },
] as const

export function PersonalRoute() {
  const { places } = useFrame()
  const t = useMessages()
  const { section } = useSearch({ from: '/member/settings' })
  const current =
    section === undefined
      ? sections[0]
      : sections.find(({ id }) => id === section)
  if (!current) return <PageFailure error={new BadSection()} />
  const { Icon, Part } = current
  const title = t('personalSettings')
  return (
    <PlacePage
      places={places}
      title={title}
      kind={title}
      mark={<Icon />}
      answer={ready(undefined)}
    >
      {() => (
        <PageBody>
          <PageSections
            label={title}
            groups={[
              {
                id: 'personal',
                title,
                sections: sections.map(({ id, name }) => ({
                  id,
                  text: t(name),
                  to: {
                    ...places.links.personal(id),
                    current: current.id === id,
                  },
                })),
              },
            ]}
          >
            <ItemPanel>
              <Part
                key={current.id}
                waiting={<PlaceSkeleton label={t('placesLoading')} />}
              >
                {(Section) => <Section />}
              </Part>
            </ItemPanel>
          </PageSections>
        </PageBody>
      )}
    </PlacePage>
  )
}
