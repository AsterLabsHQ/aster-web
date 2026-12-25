import type { PlaceAt } from './addresses'
import { PeopleSchedulePage } from '@aster/work-items'
import { useEffect, useState } from 'react'
import { part } from './part'
import { openWorkload } from './server/workload'
import { useFrame } from './surroundings'

// The chart needs no reader of Markdown, so the item loads by itself.
const bring = async () => (await import('./work')).WorkDrawer
const Work = part(bring)

// The plan of the people in a space.
export function ScheduleRoute({
  place: { spaceId },
}: {
  place: PlaceAt<'/s/$spaceId'>
}) {
  const { places, api } = useFrame()
  useEffect(() => {
    // It is there before somebody opens an item. Opening one says when it failed.
    bring().catch(() => undefined)
  }, [])
  const [workload] = useState(() => openWorkload(api.server))
  return (
    <PeopleSchedulePage
      api={workload}
      spaceId={spaceId}
      sidebarButton={places.sidebarButton}
      onTitle={places.onTitle}
      renderItem={(opened) => (
        <Work waiting={null}>
          {(WorkDrawer) => <WorkDrawer opened={opened} />}
        </Work>
      )}
    />
  )
}
