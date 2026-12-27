import {
  useAnswer,
  useKept,
  useOnScreen,
  useRefreshOf,
  useSendKey,
} from '@aster/platform'
import { useState } from 'react'
import {
  accessReading,
  type Access,
  type AccessRefusal,
  type AccessRequest,
  type AccessStatus,
  type Application,
} from '../data/access'
import {
  projectsReading,
  spacesReading,
  useWorkspaceRefresh,
  type SpacesApi,
} from '../data/places'

export function useAccess(access: Access, places: SpacesApi) {
  const { api, kind, id } = access
  const reading = accessReading(access)
  const kept = useKept(reading)
  const onScreen = useOnScreen()
  const { keyFor, forget } = useSendKey(places.newKey)
  const refresh = useRefreshOf()
  const workspace = useWorkspaceRefresh(id)
  const [busy, setBusy] = useState(false)
  const [refusal, setRefusal] = useState<AccessRefusal>()

  // The original gate stays mounted, so the same item or project opens in place.
  const answer = useAnswer({
    ...reading,
    read: async (signal): Promise<AccessStatus> => {
      const status = await reading.read(signal)
      if (status === 'member' && !signal.aborted) {
        await Promise.all([
          refresh(spacesReading(places)),
          refresh(projectsReading(places)),
          kind === 'project' && workspace(),
        ])
      }
      return status
    },
    select: (value) => value,
  })

  async function send(write: () => Promise<AccessRequest | AccessRefusal>) {
    setBusy(true)
    setRefusal(undefined)
    const result = await write()
    if (!onScreen()) return
    if (typeof result !== 'string') {
      forget()
      kept.change((previous) =>
        typeof previous === 'string'
          ? previous
          : { ...previous, request: result, canRequest: false },
      )
      if (result.status !== 'pending') await kept.refresh()
    } else if (result === 'hidden') {
      kept.change(() => 'hidden')
    } else if (result === 'taken' || result === 'changed') {
      forget()
      await kept.refresh()
    } else {
      if (result === 'key') forget()
      setRefusal(result)
    }
    setBusy(false)
  }

  return {
    answer,
    busy,
    refusal,
    retry: () => {
      void kept.refresh()
    },
    submit: (input: Application) => {
      void send(() => api.submit(input, keyFor(input)))
    },
    withdraw: ({ id: request, revision }: AccessRequest) => {
      const { withdraw } = api
      if (withdraw && revision !== undefined)
        void send(() => withdraw(request, revision))
    },
  }
}
