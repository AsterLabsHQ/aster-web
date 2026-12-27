import { SpaceChannelsPage } from '@aster/spaces/settings'
import type { PlaceAt } from './addresses'
import { openSpaceChannels } from './server/channels'
import { useFrame } from './surroundings'

export function ChannelsRoute({
  place: { spaceId },
}: {
  place: PlaceAt<'/s/$spaceId/channels'>
}) {
  const { places, api } = useFrame()
  return (
    <SpaceChannelsPage
      places={places}
      spaceId={spaceId}
      connect={(onLost) => openSpaceChannels(api.server, spaceId, onLost)}
    />
  )
}
