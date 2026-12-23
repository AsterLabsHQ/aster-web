import { PeopleSchedulePage } from '@aster/work-items'
import { Suspense, useEffect } from 'react'
import { part } from './part'
import type { Surroundings } from './work'

// The chart needs no reader of Markdown, so the item loads by itself.
const bring = async () => (await import('./work')).WorkDrawer
function workPart() {
  return part(bring, () => {
    WorkDrawer = workPart()
  })
}
let WorkDrawer = workPart()

// The plan of the people in a space.
export function ScheduleRoute({ places, api, me, spaceId }: Surroundings) {
  useEffect(() => {
    // It is there before somebody opens an item. Opening one says when it failed.
    bring().catch(() => undefined)
  }, [])
  return (
    <PeopleSchedulePage
      api={api.workload}
      spaceId={spaceId}
      sidebarButton={places.sidebarButton}
      onTitle={places.onTitle}
      renderItem={(opened) => (
        <Suspense fallback={null}>
          <WorkDrawer
            places={places}
            api={api}
            me={me}
            spaceId={spaceId}
            opened={opened}
          />
        </Suspense>
      )}
    />
  )
}
