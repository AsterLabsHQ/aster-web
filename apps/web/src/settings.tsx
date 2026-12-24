import { SpaceSettingsPage } from '@aster/spaces/settings'
import type { Surroundings } from './work'

// Settings of a space, for its administrators.
export function SettingsRoute({
  places,
  api,
  spaceId,
}: Surroundings & { spaceId: string }) {
  return (
    <SpaceSettingsPage
      places={places}
      api={api.settings}
      recycle={api.recycleBin}
      spaceId={spaceId}
    />
  )
}
