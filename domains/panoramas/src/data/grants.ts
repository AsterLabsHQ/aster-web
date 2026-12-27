import { useKept, useOnScreen, useQueue } from '@aster/platform'
import type { Access, PanoramaApi, PanoramaView, Refusal } from './api'
import {
  accessReading,
  listReading,
  rosterReading,
  viewReading,
} from './readings'

export function useGrants(api: PanoramaApi, view: PanoramaView) {
  const queue = useQueue()
  const here = useOnScreen()
  const policy = useKept(accessReading(api, view.id))
  const detail = useKept(viewReading(api, view.id))
  const list = useKept(listReading(api))
  const people = useKept(rosterReading(api, view.spaceId))
  function grant(body: Access, done: (refusal: Refusal | undefined) => void) {
    void queue(async () => {
      if (!here()) return
      const result = await api.grant(view.id, body)
      if (typeof result === 'string') {
        // A failed follow-up read must not leave revoked grants on the screen.
        if (result === 'gone' || result === 'forbidden') {
          policy.change(() => result)
          if (result === 'gone') detail.change(() => result)
          void list.refresh()
        }
        if (result === 'stale' || result === 'gone' || result === 'forbidden') {
          void policy.refresh()
          void detail.refresh()
        }
        if (result === 'access' || result === 'stale') void people.refresh()
        if (here()) done(result)
        return
      }
      policy.change(() => result)
      void detail.refresh()
      void list.refresh()
      if (here()) done(undefined)
    })
  }
  return { grant, retry: policy.refresh }
}
