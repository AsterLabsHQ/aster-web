import { SpaceSettingsPage } from '@aster/spaces/settings'
import { useState } from 'react'
import { openRecycleBin } from './server/recycle-bin'
import { openSettings } from './server/settings'
import { useFrame, type OfSpace } from './surroundings'

// Settings of a space, for its administrators.
export function SettingsRoute({ place: { spaceId } }: { place: OfSpace }) {
  const { places, api } = useFrame()
  const [settings] = useState(() => openSettings(api.server))
  const [recycle] = useState(() => openRecycleBin(api.server))
  return (
    <SpaceSettingsPage
      places={places}
      api={settings}
      recycle={recycle}
      spaceId={spaceId}
    />
  )
}
