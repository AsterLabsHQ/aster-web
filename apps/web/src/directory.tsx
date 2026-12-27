import { DirectoryPage } from '@aster/identity/directory'
import { useState } from 'react'
import { useHandoverDialog } from './handover'
import { openDirectory } from './server/directory'
import { useFrame } from './surroundings'

// Organization members, for organization administrators.
export function DirectoryRoute() {
  const { places, api, me, tenantAdmin } = useFrame()
  const handover = useHandoverDialog()
  const [directory] = useState(() => openDirectory(api.server))
  return (
    <>
      <DirectoryPage
        onHandover={(member) => {
          handover.show({ member })
        }}
        api={directory}
        me={me}
        tenantAdmin={tenantAdmin}
        onTitle={places.onTitle}
        onBack={places.links.spaces.onFollow}
      />
      {handover.dialog}
    </>
  )
}
