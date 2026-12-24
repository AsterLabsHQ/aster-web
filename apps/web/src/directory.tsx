import { DirectoryPage } from '@aster/identity/directory'
import type { Surroundings } from './work'

// Organization members, for organization administrators.
export function DirectoryRoute({
  places,
  api,
  me,
  tenantAdmin,
}: Surroundings & { tenantAdmin: boolean }) {
  return (
    <DirectoryPage
      api={api.directory}
      me={me}
      tenantAdmin={tenantAdmin}
      onTitle={places.onTitle}
      onBack={places.links.spaces.onFollow}
    />
  )
}
