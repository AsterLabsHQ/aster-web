import { useKept, useOnScreen, useQueue, useRefreshOf } from '@aster/platform'
import type {
  EditView,
  NewView,
  PanoramaApi,
  PanoramaView,
  Place,
  Refusal,
} from './api'
import { listReading, viewReading } from './readings'

type Change =
  | { kind: 'edit'; input: EditView | NewView }
  | { kind: 'remove'; places: readonly Place[] }
  | { kind: 'delete' }
type Result = PanoramaView | Refusal | undefined

function send(
  api: PanoramaApi,
  view: PanoramaView | undefined,
  change: Change,
): Promise<Result> {
  if (change.kind === 'edit') {
    const { input } = change
    if (!('revision' in input)) return api.create(input)
    if (!view || input.revision !== view.revision)
      return Promise.resolve('stale' as const)
    return api.edit(view.id, input)
  }
  if (!view) return Promise.resolve('stale' as const)
  return change.kind === 'remove'
    ? api.remove(view.id, view.revision, change.places)
    : api.delete(view.id, view.revision)
}

export function useChanges(api: PanoramaApi, view: PanoramaView | undefined) {
  const queue = useQueue()
  const here = useOnScreen()
  const refresh = useRefreshOf()
  const list = useKept(listReading(api))
  const detail = useKept(viewReading(api, view?.id))
  function reload() {
    if (!view) return
    void detail.refresh()
    void refresh({ kind: 'window', name: ['panorama', view.id] })
  }
  function submit(change: Change, done: (result: Result) => void) {
    void queue(async () => {
      if (!here()) return
      const result = await send(api, view, change)
      if (typeof result === 'string') {
        if (view && result === 'gone') {
          detail.change(() => result)
          list.change((items) => items.filter((item) => item.id !== view.id))
          void detail.refresh()
          void list.refresh()
        } else if (
          result === 'forbidden' ||
          result === 'stale' ||
          result === 'membership' ||
          result === 'source'
        ) {
          reload()
          void list.refresh()
        }
      } else {
        if (result) {
          if (view) detail.change(() => result)
          void refresh({ kind: 'window', name: ['panorama', result.id] })
        } else if (view) {
          list.change((items) => items.filter((item) => item.id !== view.id))
          detail.change(() => 'gone')
          void refresh({ kind: 'detail', name: ['panorama-bin', view.spaceId] })
        }
        void list.refresh()
      }
      if (here()) done(result)
    })
  }
  return { submit, reload }
}
