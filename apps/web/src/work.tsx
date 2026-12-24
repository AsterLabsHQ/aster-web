import { useVisit } from '@aster/search'
import { useSpaces, useWorkspace, type Places } from '@aster/spaces'
import { RecordDrawer, type OpenedWork } from '@aster/work-items'
import { useState } from 'react'
import type { Api } from './composition'
import { part } from './part'
import { openRecords } from './server/records'
import { openSearch } from './server/search'

function workTimePart() {
  return part(
    async () => (await import('./work-time')).WorkTimeTab,
    () => {
      WorkTimeTab = workTimePart()
    },
  )
}
let WorkTimeTab = workTimePart()

export type Surroundings = {
  readonly places: Places
  readonly api: Api
  readonly me: string
}

// The drawer of an item, with the part of its project that it needs.
export function WorkDrawer({
  places,
  api,
  me,
  opened,
}: Surroundings & { opened: OpenedWork }) {
  const { place } = opened
  const [records] = useState(() => openRecords(api.server))
  const [search] = useState(() => openSearch(api.server))
  useVisit(search, opened.open ? place : undefined)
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
                readOnly: answer.value.role === 'viewer',
                types: answer.value.types,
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
      renderWorkTime={({
        place: itemPlace,
        readOnly,
        me: memberId,
        teamSummary,
      }) => (
        <WorkTimeTab
          server={api.server}
          place={itemPlace}
          readOnly={readOnly}
          me={memberId}
          teamSummary={teamSummary}
        />
      )}
      focusRequest={opened.focusRequest}
      returnFocus={opened.returnFocus}
    />
  )
}
