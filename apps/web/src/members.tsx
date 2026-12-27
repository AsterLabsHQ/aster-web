import { ProjectMembersPage, SpaceMembersPage } from '@aster/spaces/members'
import { useState } from 'react'
import { useHandoverDialog } from './handover'
import { openRequests } from './server/access-requests'
import { openMembers } from './server/members'
import { useFrame } from './surroundings'

// Who belongs to a space, or to one of its projects.
export function MembersRoute({
  place,
}: {
  place:
    | { readonly spaceId: string }
    | { readonly projectId: string; readonly spaceId?: string }
}) {
  const { places, api, me } = useFrame()
  const handover = useHandoverDialog()
  const [members] = useState(() => openMembers(api.server))
  const [requests] = useState(() =>
    openRequests(api.server)(
      'projectId' in place
        ? { kind: 'project', id: place.projectId }
        : { kind: 'space', id: place.spaceId },
    ),
  )
  return !('projectId' in place) ? (
    <SpaceMembersPage
      places={places}
      api={members}
      requests={requests}
      me={me}
      spaceId={place.spaceId}
    />
  ) : (
    <>
      <ProjectMembersPage
        onHandover={({ project }, member) => {
          handover.show({ projectId: project.id, member })
        }}
        places={places}
        api={members}
        requests={requests}
        me={me}
        spaceId={place.spaceId}
        projectId={place.projectId}
      />
      {handover.dialog}
    </>
  )
}
