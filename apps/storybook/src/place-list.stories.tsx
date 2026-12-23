import { useMessages } from '@aster/i18n/stories'
import { Place, PlaceList, PlaceSkeleton, SpaceIcon } from '@aster/ui'
import { FolderKanban } from '@aster/ui/icons'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { expect } from 'storybook/test'
import { FormExample, formArgs, type FormArgs } from './form-examples'

function Places() {
  const t = useMessages()
  const [followed, setFollowed] = useState('')
  function followSpaces() {
    setFollowed('spaces')
  }
  function followProjects() {
    setFollowed('projects')
  }
  return (
    <>
      <PlaceList label={t('shellSpaces')}>
        <Place
          to={{ href: '#spaces', onFollow: followSpaces }}
          mark={<SpaceIcon icon="House" />}
          text={t('shellSpaces')}
        />
        <Place
          to={{ href: '#projects', onFollow: followProjects }}
          mark={<FolderKanban />}
          text={t('shellProjects')}
        />
        <Place mark={<FolderKanban />} text={t('modules')} />
      </PlaceList>
      <PlaceSkeleton label={t('placesLoading')} />
      <output data-testid="followed">{followed}</output>
    </>
  )
}
function Example(settings: FormArgs) {
  return (
    <FormExample settings={settings} width="details">
      <Places />
    </FormExample>
  )
}
const meta = {
  title: 'UI/PlaceList',
  component: Example,
  args: formArgs,
} satisfies Meta<typeof Example>
export default meta
// A row without an address is no link.
export const Rows: StoryObj<typeof meta> = {
  play: async ({ canvas, userEvent }) => {
    const [first, ...others] = canvas.getAllByRole('link')
    await expect(others).toHaveLength(1)
    if (!first) throw new Error('No link')
    await userEvent.click(first)
    await expect(canvas.getByTestId('followed')).toHaveTextContent('spaces')
  },
}
