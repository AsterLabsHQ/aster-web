import { SpaceAuditPage } from '@aster/spaces/audit'
import { useState } from 'react'
import { openSpaceAudit } from './server/space-audit'
import type { Surroundings } from './work'

// Audit log of a space, for its administrators.
export function AuditRoute({
  places,
  api,
  spaceId,
}: Surroundings & { spaceId: string }) {
  const [audit] = useState(() => openSpaceAudit(api.server))
  return <SpaceAuditPage places={places} api={audit} spaceId={spaceId} />
}
