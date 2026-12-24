import { WorkTimePanel } from '@aster/work-items/work-time'
import { useState } from 'react'
import type { Server } from './server/guard'
import { openWorkTime } from './server/work-time'

// Work time tab of one item, loaded only when opened.
export function WorkTimeTab({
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
