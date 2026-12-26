import { WorkTimePanel } from '@aster/work-items/work-time'
import { useState } from 'react'
import { openWorkTime } from './server/work-time'
import { useFrame, type OpenedRecord } from './surroundings'

// The work time that a person logged on an item.
export function WorkTimePart({
  item: { workspace, type, recordId, readOnly },
}: {
  item: OpenedRecord
}) {
  const { api, me } = useFrame()
  const [workTime] = useState(() => openWorkTime(api.server))
  return (
    <WorkTimePanel
      api={workTime}
      place={{ projectId: workspace.project.id, recordId }}
      me={me}
      readOnly={readOnly}
      teamSummary={type.teamWorkTime ?? false}
    />
  )
}
