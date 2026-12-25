import { ProjectMembersPage, SpaceMembersPage } from '@aster/spaces/members'
import { useState } from 'react'
import { openMembers } from './server/members'
import { useFrame } from './surroundings'

// Who belongs to a space, or to one of its projects.
export function MembersRoute({
  place: { spaceId, projectId },
}: {
  place: { readonly spaceId: string; readonly projectId?: string }
}) {
  const { places, api, me } = useFrame()
  const [members] = useState(() => openMembers(api.server))
  return projectId === undefined ? (
    <SpaceMembersPage places={places} api={members} me={me} spaceId={spaceId} />
  ) : (
    <ProjectMembersPage
      places={places}
      api={members}
      me={me}
      spaceId={spaceId}
      projectId={projectId}
    />
  )
}
