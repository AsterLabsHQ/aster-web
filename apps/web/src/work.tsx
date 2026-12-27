import { currentDay, useLocale } from '@aster/i18n'
import { isWeekend } from '@aster/ui'
import type { ReactNode } from 'react'
import { useVisit } from '@aster/search'
import { useSpaces, useWorkspace } from '@aster/spaces'
import {
  RecordDrawer,
  useDateLabels,
  useViewLabels,
  type OpenedWork,
} from '@aster/work-items'
import { useState } from 'react'
import { useRecordParts } from './record-parts'
import { openItem } from './server/item'
import { openSearch } from './server/search'
import { useFrame } from './surroundings'

// The drawer of an item, with the part of its project that it needs.
export function WorkDrawer({ opened }: { opened: OpenedWork }) {
  const { places, api, me } = useFrame()
  const { place } = opened
  const [records] = useState(() => openItem(api.server))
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
                href: places.links.record(
                  answer.value.project.spaceId,
                  place.projectId,
                  place.recordId,
                ).href,
                role: answer.value.role,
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

// These labels belong to the same work item filters in a list and in a chart.
function useWorkFilter() {
  const labels = useViewLabels()
  const dates = useDateLabels(useLocale())
  const [today] = useState(currentDay)
  return {
    labels,
    dates: { ...dates, today, calendar: { isNonWorking: isWeekend } },
  }
}
export function WorkFilterTools({
  children,
}: {
  children: (filter: ReturnType<typeof useWorkFilter>) => ReactNode
}) {
  return children(useWorkFilter())
}
