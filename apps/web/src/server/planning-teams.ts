import type { PlanningTeamsApi } from '@aster/organization/teams'
import { connectDirectory } from '@aster/transport/directory'
import { connectPlanningTeams } from '@aster/transport/planning-teams'
import type { Api } from '../composition'
import { organizationCalls } from './organization'
import { teamRefusal } from './team-refusal'

export function openPlanningTeams(
  { server, spaces }: Pick<Api, 'server' | 'spaces'>,
  onLost: () => void,
): PlanningTeamsApi {
  const api = connectPlanningTeams(server.token)
  const directory = connectDirectory(server.token)
  const { read, write } = organizationCalls(server, onLost, teamRefusal)
  return {
    list: (signal) => read(api.listPlanningTeams(signal)),
    team: (id, signal) => read(api.getPlanningTeam(id, signal)),
    spaces: spaces.listSpaces,
    members: async (signal) => {
      const people = await read(directory.listTenantMembers(signal))
      return (
        people?.map(({ id, name, active, kind }) => ({
          id,
          name,
          active,
          kind,
        })) ?? null
      )
    },
    departments: async (signal) => {
      const result = await read(api.getOrganizationDirectory(signal))
      return (
        result?.departments.map(({ id, name, key, active, parentKey }) => ({
          id,
          name,
          key,
          active,
          ...(parentKey !== undefined && { parentKey }),
        })) ?? null
      )
    },
    create: (body) => write(api.createPlanningTeam(body)),
    update: (id, body) => write(api.updatePlanningTeam(id, body)),
  }
}
