import type { PlaceAt } from './addresses'
import { SpaceAuditPage } from '@aster/spaces/audit'
import { useState } from 'react'
import { openSpaceAudit } from './server/space-audit'
import { useFrame } from './surroundings'

// Audit log of a space, for its administrators.
export function AuditRoute({
  place: { spaceId },
}: {
  place: PlaceAt<'/s/$spaceId'>
}) {
  const { places, api } = useFrame()
  const [audit] = useState(() => openSpaceAudit(api.server))
  return <SpaceAuditPage places={places} api={audit} spaceId={spaceId} />
}
