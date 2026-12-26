import { Session } from '@aster/identity'
import type { UnreadApi } from '@aster/inbox'
import type { SpacesApi } from '@aster/spaces'
import { loadConfig } from '@aster/transport'
import { connectSession } from '@aster/transport/session'
import { connectUnread } from '@aster/transport/unread'
import { createAccess } from './server/access'
import { createGuard, type Server } from './server/guard'
import { openSpaces, type ProjectType } from './server/spaces'
import { reportError } from './policy'

export type { Access } from './server/access'
export type { ProjectType } from './server/spaces'
// What the frame needs. Each part that loads later opens its own calls to the server.
export type Api = {
  readonly server: Server
  readonly spaces: SpacesApi<ProjectType>
  readonly unread: UnreadApi
  readonly maintain: (warning: (expiring: boolean) => void) => () => void
}

export async function bootstrap() {
  const config = await loadConfig()
  const calls = connectSession()
  // Rechecking identity after a refusal must not extend the session.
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
  let epoch: number | undefined
  let warn: ((expiring: boolean) => void) | undefined
  let expiring = false
  function maintain(notify: (expiring: boolean) => void) {
    const owner = session.read()
    if (owner.state !== 'authenticated') throw new Error('SESSION_MASKED')
    warn = notify
    if (owner.epoch !== epoch) {
      epoch = owner.epoch
      expiring = false
      function update(value: boolean) {
        if (owner.epoch !== epoch) return
        expiring = value
        warn?.(value)
      }
      const { resources } = owner
      void resources
        .run(
          () => import('./server/renewal'),
          ({ startRenewal, renewalHost }) => {
            startRenewal(session, calls, {
              ...renewalHost,
              onExpiryWarning: update,
            })
          },
        )
        .catch((error: unknown) => {
          reportError(error)
          if (!resources.signal.aborted) update(true)
        })
    }
    notify(expiring)
    return () => {
      if (warn === notify) warn = undefined
    }
  }
  const { countUnread } = connectUnread(calls.token)
  return {
    config,
    session,
    access: createAccess(calls, session, guard),
    api: {
      server,
      maintain,
      spaces: openSpaces(server),
      unread: { countUnread: (signal) => guard(countUnread(signal)) },
    } satisfies Api,
  }
}
