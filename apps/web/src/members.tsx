import { ProjectMembersPage, SpaceMembersPage } from '@aster/spaces/members'
import { useState } from 'react'
import { openMembers } from './server/members'
import { useFrame, type OfProject, type OfSpace } from './surroundings'

// Who belongs to a space.
export function SpaceMembersRoute({ place: { spaceId } }: { place: OfSpace }) {
  const { places, api, me } = useFrame()
  const [members] = useState(() => openMembers(api.server))
  return (
    <SpaceMembersPage places={places} api={members} me={me} spaceId={spaceId} />
  )
}

// Who belongs to a project.
export function ProjectMembersRoute({
  place: { spaceId, projectId },
}: {
  place: OfProject
}) {
  const { places, api, me } = useFrame()
  const [members] = useState(() => openMembers(api.server))
  return (
    <ProjectMembersPage
      places={places}
      api={members}
      me={me}
      spaceId={spaceId}
      projectId={projectId}
    />
  )
}
