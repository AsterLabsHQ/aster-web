import { ProjectMembersPage, SpaceMembersPage } from '@aster/spaces/members'
import type { Surroundings } from './work'

// Who belongs to a space, or to one of its projects.
export function MembersRoute({
  places,
  api,
  me,
  spaceId,
  projectId,
}: Surroundings & { spaceId: string; projectId: string | undefined }) {
  return projectId === undefined ? (
    <SpaceMembersPage
      places={places}
      api={api.members}
      me={me}
      spaceId={spaceId}
    />
  ) : (
    <ProjectMembersPage
      places={places}
      api={api.members}
      me={me}
      spaceId={spaceId}
      projectId={projectId}
    />
  )
}
