import { Session } from '@aster/identity'
import type { UnreadApi } from '@aster/inbox'
import type { SpacesApi } from '@aster/spaces'
import { loadConfig } from '@aster/transport'
import { connectSession } from '@aster/transport/session'
import { connectUnread } from '@aster/transport/unread'
import { createAccess } from './server/access'
import { createGuard, type Server } from './server/guard'
import { openSpaces, type ProjectType } from './server/spaces'

export type { Access } from './server/access'
export type { ProjectType } from './server/spaces'
// What the frame needs. Each part that loads later opens its own calls to the server.
export type Api = {
  readonly server: Server
  readonly spaces: SpacesApi<ProjectType>
  readonly unread: UnreadApi
}

export async function bootstrap() {
  const config = await loadConfig()
  const calls = connectSession()
  // The server has no renewal. Reading the session again keeps what is on the
  // screen while the same person is signed in.
  const session = new Session({
    verify: calls.readSession,
    renew: calls.readSession,
  })
  const guard = createGuard(session)
  const server: Server = {
    token: calls.token,
    guard,
    checkRights: async () => {
      if (session.read().state === 'authenticated') await session.renew()
    },
  }
  const { countUnread } = connectUnread(calls.token)
  return {
    config,
    session,
    access: createAccess(calls, session, guard),
    api: {
      server,
      spaces: openSpaces(server),
      unread: { countUnread: (signal) => guard(countUnread(signal)) },
    } satisfies Api,
  }
}
