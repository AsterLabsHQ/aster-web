import { moduleIcon, type Places, type Workspace } from '@aster/spaces'
import { RecordLinks } from '@aster/work-items/links'
import { useState } from 'react'
import { openLinks } from './server/links'
import type { Server } from './server/guard'

// The items that belong to one item, in its project.
export function LinksPart({
  places,
  server,
  workspace: { project, role, types, modules, relations },
  recordId,
  typeId,
}: {
  places: Places
  server: Server
  workspace: Workspace
  recordId: string
  typeId: string
}) {
  const [links] = useState(() => openLinks(server))
  return (
    <RecordLinks
      api={links}
      place={{ projectId: project.id, recordId }}
      typeId={typeId}
      types={types}
      relations={relations}
      readOnly={role === 'viewer'}
      mark={(id) => moduleIcon(modules.find((one) => one.typeId === id)?.icon)}
      linkToItem={(id) => places.links.record(project.spaceId, project.id, id)}
    />
  )
}
