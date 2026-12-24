import { WorkTimePanel } from '@aster/work-items/work-time'
import { useState } from 'react'
import type { Server } from './server/guard'
import { openWorkTime } from './server/work-time'

// The work time that a person logged on an item.
export function WorkTimePart({
  server,
  place,
  me,
  readOnly,
  teamSummary,
}: {
  server: Server
  place: { readonly projectId: string; readonly recordId: string }
  me: string
  readOnly: boolean
  teamSummary: boolean
}) {
  const [workTime] = useState(() => openWorkTime(server))
  return (
    <WorkTimePanel
      api={workTime}
      place={place}
      me={me}
      readOnly={readOnly}
      teamSummary={teamSummary}
    />
  )
}
