import { EntryIcon } from '@aster/ui'
import { RecordLinks } from '@aster/work-items/links'
import { useState } from 'react'
import { openLinks } from './server/links'
import { useFrame, type OpenedRecord } from './surroundings'

// The items that belong to one item, in its project.
export function LinksPart({
  item: {
    workspace: { project, role, types, modules, relations },
    type,
    recordId,
  },
}: {
  item: OpenedRecord
}) {
  const { places, api } = useFrame()
  const [links] = useState(() => openLinks(api.server))
  return (
    <RecordLinks
      api={links}
      place={{ projectId: project.id, recordId }}
      typeId={type.id}
      types={types}
      relations={relations}
      readOnly={role === 'viewer'}
      mark={(id) => (
        <EntryIcon icon={modules.find((one) => one.typeId === id)?.icon} />
      )}
      linkToItem={(id) => places.links.record(project.spaceId, project.id, id)}
    />
  )
}
