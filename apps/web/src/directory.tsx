import { DirectoryPage } from '@aster/identity/directory'
import { useState } from 'react'
import { openDirectory } from './server/directory'
import { useFrame } from './surroundings'

// Organization members, for organization administrators.
export function DirectoryRoute() {
  const { places, api, me, tenantAdmin } = useFrame()
  const [directory] = useState(() => openDirectory(api.server))
  return (
    <DirectoryPage
      api={directory}
      me={me}
      tenantAdmin={tenantAdmin}
      onTitle={places.onTitle}
      onBack={places.links.spaces.onFollow}
    />
  )
}
