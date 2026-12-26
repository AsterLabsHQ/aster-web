import { useAllProjects } from '@aster/spaces'
import { MyTimePage } from '@aster/work-items/my-time'
import { useState } from 'react'
import { part } from './part'
import { openMyTime } from './server/my-time'
import { useFrame } from './surroundings'

const Work = part(async () => (await import('./work')).WorkDrawer)

export function MyTimeRoute() {
  const { places, api } = useFrame()
  const [time] = useState(() => openMyTime(api.server))
  const projects = useAllProjects(places.api)
  return (
    <MyTimePage
      api={time}
      onTitle={places.onTitle}
      work={places.links.myWork}
      // An entry names its project, but not the space that the address needs.
      linkTo={({ projectId, recordId }) => {
        const project =
          projects.state === 'ready'
            ? projects.value.find(({ id }) => id === projectId)
            : undefined
        return (
          project && places.links.record(project.spaceId, projectId, recordId)
        )
      }}
      renderItem={(opened) => (
        <Work waiting={null}>
          {(WorkDrawer) => <WorkDrawer opened={opened} />}
        </Work>
      )}
    />
  )
}
