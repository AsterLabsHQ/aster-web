import { RecordDevelopment } from '@aster/work-items/development'
import { useState } from 'react'
import { openDevelopment } from './server/development'
import { useFrame, type OpenedRecord } from './surroundings'

// The branches, commits and pull requests of one item.
export function DevelopmentPart({
  item: {
    workspace: { project },
    readOnly,
    recordId,
  },
}: {
  item: OpenedRecord
}) {
  const { api } = useFrame()
  const [development] = useState(() => openDevelopment(api.server))
  return (
    <RecordDevelopment
      api={development}
      place={{ projectId: project.id, recordId }}
      readOnly={readOnly}
    />
  )
}
