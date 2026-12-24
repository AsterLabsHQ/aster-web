import { ProjectMembersPage, SpaceMembersPage } from '@aster/spaces/members'
import { useState } from 'react'
import { openMembers } from './server/members'
import type { Surroundings } from './work'

// Who belongs to a space, or to one of its projects.
export function MembersRoute({
  places,
  api,
  me,
  spaceId,
  projectId,
}: Surroundings & { spaceId: string; projectId: string | undefined }) {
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
