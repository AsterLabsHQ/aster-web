import { WorkCalendarSection } from '@aster/organization/work-calendar'
import { useState } from 'react'
import { useRefreshCapacity } from './capacity'
import { openWorkCalendar } from './server/work-calendar'
import { useFrame } from './surroundings'

export function OrganizationWorkCalendar({ onLost }: { onLost: () => void }) {
  const { api } = useFrame()
  const refresh = useRefreshCapacity()
  const [calendar] = useState(() => openWorkCalendar(api, onLost, refresh))
  return <WorkCalendarSection api={calendar} />
}
