import { useMessages } from '@aster/i18n'
import { useSpaces, useWorkspace, type Places } from '@aster/spaces'
import { RecordDrawer, type OpenedWork } from '@aster/work-items'
import type { Api } from './composition'

export type Surroundings = {
  readonly places: Places
  readonly api: Api
  readonly me: string
  readonly spaceId: string
}

// The drawer of an item, with the part of its project that it needs.
export function WorkDrawer({
  places,
  api,
  me,
  spaceId,
  opened,
}: Surroundings & { opened: OpenedWork }) {
  const t = useMessages()
  const { place } = opened
  const answer = useWorkspace(places.api, place.projectId)
  const spaces = useSpaces(places.api)
  const space =
    spaces.state === 'ready'
      ? spaces.value.find(({ id }) => id === spaceId)
      : undefined
  return (
    <RecordDrawer
      open={opened.open}
      api={api.records}
      me={me}
      place={place}
      space={space?.name ?? t('shellSpaces')}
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
        places.links.record(spaceId, place.projectId, place.recordId).onFollow
      }
      onClose={opened.onClose}
      onChanged={opened.onChanged}
      focusRequest={opened.focusRequest}
      returnFocus={opened.returnFocus}
    />
  )
}
