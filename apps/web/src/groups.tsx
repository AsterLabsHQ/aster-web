import { SpaceGroupsPage } from '@aster/spaces/settings'
import type { PlaceAt } from './addresses'
import { openSpaceGroups } from './server/groups'
import { useFrame } from './surroundings'

export function GroupsRoute({
  place: { spaceId },
}: {
  place: PlaceAt<'/s/$spaceId/groups'>
}) {
  const { places, api } = useFrame()
  return (
    <SpaceGroupsPage
      places={places}
      spaceId={spaceId}
      connect={(onLost) => openSpaceGroups(api.server, spaceId, onLost)}
    />
  )
}
