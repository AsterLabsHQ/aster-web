import { useVisit } from '@aster/search'
import { useSpaces, useWorkspace } from '@aster/spaces'
import { RecordDrawer, type OpenedWork } from '@aster/work-items'
import { useState } from 'react'
import { useRecordParts } from './record-parts'
import { openRecords } from './server/records'
import { openSearch } from './server/search'
import { useFrame } from './surroundings'

// The drawer of an item, with the part of its project that it needs.
export function WorkDrawer({ opened }: { opened: OpenedWork }) {
  const { places, api, me } = useFrame()
  const { place } = opened
  const [records] = useState(() => openRecords(api.server))
  const [search] = useState(() => openSearch(api.server))
  useVisit(search, opened.open ? place : undefined)
  const partsOf = useRecordParts(place.recordId)
  const answer = useWorkspace(places.api, place.projectId)
  const spaces = useSpaces(places.api)
  // People also work in the projects of other spaces.
  const home =
    answer.state === 'ready' ? answer.value?.project.spaceId : undefined
  const space =
    spaces.state === 'ready'
      ? spaces.value.find(({ id }) => id === home)
      : undefined
  return (
    <RecordDrawer
      open={opened.open}
      api={records}
      me={me}
      place={place}
      space={space?.name}
      project={
        answer.state === 'ready'
          ? {
              state: 'ready',
              value: answer.value && {
                name: answer.value.project.name,
                archive: places.links.projectArchive(
                  answer.value.project.spaceId,
                  place.projectId,
                ),
                href: places.links.record(
                  answer.value.project.spaceId,
                  place.projectId,
                  place.recordId,
                ).href,
                readOnly: answer.value.role === 'viewer',
                types: answer.value.types,
                ...partsOf(answer.value),
              },
            }
          : answer
      }
      onOpenPage={
        home === undefined
          ? undefined
          : places.links.record(home, place.projectId, place.recordId).onFollow
      }
      onClose={opened.onClose}
      onChanged={opened.onChanged}
      focusRequest={opened.focusRequest}
      returnFocus={opened.returnFocus}
    />
  )
}
