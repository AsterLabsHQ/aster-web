import { Applications } from '@aster/organization/applications'
import { useState } from 'react'
import { openApplications } from './server/applications'
import { useFrame } from './surroundings'

export function OrganizationApplications({ onLost }: { onLost: () => void }) {
  const { api } = useFrame()
  const [applications] = useState(() => openApplications(api, onLost))
  return <Applications api={applications} />
}
