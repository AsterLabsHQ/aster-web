import type { ApplicationsApi } from '@aster/organization/applications'
import { copyText } from '@aster/platform/browser'
import { connectApplications } from '@aster/transport/applications'
import type { Api } from '../composition'
import { applicationRefusal } from './application-refusal'
import { organizationCalls } from './organization'

export function openApplications(
  { server, spaces }: Pick<Api, 'server' | 'spaces'>,
  onLost: () => void,
): ApplicationsApi {
  const api = connectApplications(server.token)
  const { read, write } = organizationCalls(server, onLost, applicationRefusal)
  return {
    definitions: (signal) => read(api.listApplications(signal)),
    installations: (signal) => read(api.listApplicationInstallations(signal)),
    grants: (id, signal) => read(api.listApplicationProjectGrants(id, signal)),
    projects: async (signal) => {
      const [projects, places] = await Promise.all([
        spaces.listProjects(signal),
        spaces.listSpaces(signal),
      ])
      const names = new Map(places.map(({ id, name }) => [id, name]))
      return projects.map(({ id, name, spaceId }) => {
        const spaceName = names.get(spaceId)
        return { id, name, ...(spaceName !== undefined && { spaceName }) }
      })
    },
    create: (input) => write(api.createApplication(input)),
    install: (input) => write(api.installApplication(input)),
    rotate: (id) => write(api.rotateApplicationSecret(id)),
    uninstall: (id) =>
      write(api.uninstallApplication(id).then(() => undefined)),
    setGrant: (installationId, projectId, input) =>
      write(
        api.setApplicationProjectGrant({ installationId, projectId }, input),
      ),
    removeGrant: (installationId, projectId) =>
      write(
        api
          .removeApplicationProjectGrant({ installationId, projectId })
          .then(() => undefined),
      ),
    copy: copyText,
  }
}
