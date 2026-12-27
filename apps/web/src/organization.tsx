import { useMessages } from '@aster/i18n/web'
import { OrganizationPage } from '@aster/organization'
import { PlacePage, ready } from '@aster/spaces'
import { PlaceSkeleton } from '@aster/ui'
import { Building2 } from '@aster/ui/icons'
import { useSearch } from '@tanstack/react-router'
import { useState } from 'react'
import { organizationSections } from './organization-sections'
import { PageFailure } from './page-states'
import { badSection } from './policy'
import { useFrame } from './surroundings'

export function OrganizationRoute() {
  const { places, tenantAdmin } = useFrame()
  const t = useMessages()
  const [lost, setLost] = useState(false)
  const { section } = useSearch({ from: '/member/organization' })
  const current =
    section === undefined
      ? organizationSections[0]
      : organizationSections.find(({ id }) => id === section)
  if (!current) return <PageFailure error={badSection} />
  const { Part, Layout, id } = current
  const title = t('organizationSettings')
  return (
    <PlacePage
      places={places}
      title={title}
      kind={title}
      mark={<Building2 />}
      answer={ready(undefined)}
    >
      {() => (
        <OrganizationPage
          title={title}
          tenantAdmin={tenantAdmin && !lost}
          sections={organizationSections}
          current={id}
          linkTo={places.links.organization}
        >
          <Layout>
            <Part
              key={id}
              waiting={<PlaceSkeleton label={t('placesLoading')} />}
            >
              {(Section) => (
                <Section
                  onLost={() => {
                    setLost(true)
                  }}
                />
              )}
            </Part>
          </Layout>
        </OrganizationPage>
      )}
    </PlacePage>
  )
}
