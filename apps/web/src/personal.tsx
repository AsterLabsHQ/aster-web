import { useMessages } from '@aster/i18n/web'
import { PlacePage, ready } from '@aster/spaces'
import { FormColumn, PageBody, PageSections, PlaceSkeleton } from '@aster/ui'
import { Settings } from '@aster/ui/icons'
import { useSearch } from '@tanstack/react-router'
import { PageFailure } from './page-states'
import { badSection } from './policy'
import { personalSections } from './personal-sections'
import { useFrame } from './surroundings'

export function PersonalRoute() {
  const { places } = useFrame()
  const t = useMessages()
  const { section } = useSearch({ from: '/member/settings' })
  const current =
    section === undefined
      ? personalSections[0]
      : personalSections.find(({ id }) => id === section)
  if (!current) return <PageFailure error={badSection} />
  const { Part } = current
  const title = t('personalSettings')
  return (
    <PlacePage
      places={places}
      title={title}
      kind={title}
      mark={<Settings />}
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
                sections: personalSections.map(({ id, name }) => ({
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
            <FormColumn>
              <Part
                key={current.id}
                waiting={<PlaceSkeleton label={t('placesLoading')} />}
              >
                {(Section) => <Section />}
              </Part>
            </FormColumn>
          </PageSections>
        </PageBody>
      )}
    </PlacePage>
  )
}
