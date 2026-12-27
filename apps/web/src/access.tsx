import { AccessPage, type AccessPlace } from '@aster/spaces/access'
import { useState } from 'react'
import { openRequests } from './server/access-requests'
import { useFrame } from './surroundings'

// Instead of a page that this person cannot open.
export function AccessRoute({ place }: { place: AccessPlace }) {
  const { places, api } = useFrame()
  const [requests] = useState(() => openRequests(api.server)(place))
  return <AccessPage places={places} access={{ ...place, api: requests }} />
}
