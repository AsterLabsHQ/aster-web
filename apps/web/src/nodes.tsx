import { RecordNodes, type RecordNodesProps } from '@aster/work-items/nodes'
import { useState } from 'react'
import type { Server } from './server/guard'
import { openNodes } from './server/nodes'

// The nodes that an item passes.
export function NodesPart({
  server,
  place,
  detail,
  type,
  readOnly,
  me,
}: Omit<RecordNodesProps, 'api'> & { server: Server }) {
  const [nodes] = useState(() => openNodes(server))
  return (
    <RecordNodes
      api={nodes}
      place={place}
      detail={detail}
      type={type}
      readOnly={readOnly}
      me={me}
    />
  )
}
