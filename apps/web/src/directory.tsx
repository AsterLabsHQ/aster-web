import { DirectoryPage } from '@aster/identity/directory'
import { useState } from 'react'
import { openDirectory } from './server/directory'
import type { Surroundings } from './work'

// Organization members, for organization administrators.
export function DirectoryRoute({
  places,
  api,
  me,
  tenantAdmin,
}: Surroundings & { tenantAdmin: boolean }) {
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
