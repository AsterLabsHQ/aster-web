import { MyWorkPage } from '@aster/work-items/mine'
import { useState } from 'react'
import { part } from './part'
import { openMyWork } from './server/my-work'
import { useFrame } from './surroundings'

const Work = part(async () => (await import('./work')).WorkDrawer)

export function MyWorkRoute() {
  const { places, api } = useFrame()
  const [mine] = useState(() => openMyWork(api.server))
  return (
    <MyWorkPage
      api={mine}
      onTitle={places.onTitle}
      linkTo={places.links.record}
      time={places.links.myTime}
      renderItem={(opened) => (
        <Work waiting={null}>
          {(WorkDrawer) => <WorkDrawer opened={opened} />}
        </Work>
      )}
    />
  )
}
