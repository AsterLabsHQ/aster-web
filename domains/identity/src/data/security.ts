import {
  useAnswer,
  useKept,
  useOnScreen,
  type CancellationSignal,
  type Reading,
} from '@aster/platform'

export type DeviceSession = {
  readonly id: string
  readonly method: string
  readonly signedInAt: string
  readonly expiresAt: string
  readonly current: boolean
}
type Connection = {
  readonly id: string
  readonly name: string
}
type Link = {
  readonly connectionId: string
  readonly connectionName: string
  readonly linkedAt: string
}
type Services = {
  readonly available: readonly Connection[]
  readonly linked: readonly Link[]
}
export type SecurityRefusal =
  'last' | 'current' | 'unavailable' | 'forbidden' | 'failed'
export type SecurityApi = {
  readonly sessions: (
    signal: CancellationSignal,
  ) => Promise<readonly DeviceSession[]>
  readonly services: (signal: CancellationSignal) => Promise<Services>
  readonly end: (id: string) => Promise<SecurityRefusal | undefined>
  readonly endOthers: () => Promise<SecurityRefusal | undefined>
  readonly start: (id: string) => Promise<{ url: string } | SecurityRefusal>
  readonly disconnect: (id: string) => Promise<SecurityRefusal | undefined>
}

export type Removal =
  | { readonly kind: 'session'; readonly id: string; readonly time: string }
  | { readonly kind: 'others' }
  | { readonly kind: 'link'; readonly id: string; readonly name: string }

// Keep linked services visible even when the organization stops offering them.
export function signInServices({ available, linked }: Services) {
  const services = new Map(available.map((one) => [one.id, one.name]))
  const connected = linked.map(
    ({ connectionId: id, connectionName, linkedAt }) => {
      const name = services.get(id)
      services.delete(id)
      return {
        id,
        name: name ?? connectionName,
        linkedAt,
        active: name !== undefined,
      }
    },
  )
  return [
    ...connected,
    ...Array.from(services, ([id, name]) => ({
      id,
      name,
      linkedAt: undefined,
      active: true,
    })),
  ]
}

export function useSecurity(
  api: SecurityApi,
  openProvider: (url: string) => void,
) {
  const isOnScreen = useOnScreen()
  // These lists can change in another tab. Reopen them with a fresh reading.
  const devices: Reading<readonly DeviceSession[]> = {
    kind: 'preview',
    name: ['own-sessions'],
    staleTime: 0,
    read: api.sessions,
  }
  const services: Reading<Services> = {
    kind: 'preview',
    name: ['own-services'],
    staleTime: 0,
    read: api.services,
  }
  const sessions = useKept(devices)
  const links = useKept(services)
  const signedIn = useAnswer({
    ...devices,
    select: (items) =>
      items.toSorted((a, b) => Number(b.current) - Number(a.current)),
  })
  const providers = useAnswer({ ...services, select: signInServices })

  async function connect(id: string) {
    const result = await api.start(id)
    if (typeof result === 'string') return result
    if (isOnScreen()) openProvider(result.url)
    return undefined
  }

  function remove(action: Removal) {
    switch (action.kind) {
      case 'session':
        return api.end(action.id)
      case 'others':
        return api.endOthers()
      case 'link':
        return api.disconnect(action.id)
    }
  }

  // A confirmed action may also have ended sessions opened by the same account or service.
  // The rows leave with the answer, when the focus is back in the list.
  async function removed(action: Removal) {
    await Promise.all([
      sessions.refresh(),
      action.kind === 'link' && links.refresh(),
    ])
    if (action.kind === 'link')
      links.change((value) => ({
        ...value,
        linked: value.linked.filter((link) => link.connectionId !== action.id),
      }))
    else
      sessions.change((value) =>
        value.filter((one) =>
          action.kind === 'others' ? one.current : one.id !== action.id,
        ),
      )
  }
  return {
    signedIn,
    providers,
    connect,
    remove,
    removed,
    passwordChanged: () => {
      void sessions.refresh()
    },
  }
}
