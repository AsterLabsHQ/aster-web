import { PlanningTeams } from '@aster/organization/teams'
import { useState } from 'react'
import { openPlanningTeams } from './server/planning-teams'
import { useFrame } from './surroundings'

export function OrganizationTeams({ onLost }: { onLost: () => void }) {
  const { api } = useFrame()
  const [teams] = useState(() => openPlanningTeams(api, onLost))
  return <PlanningTeams api={teams} />
}
