import type { useListFocus } from '@aster/ui'
import type { PanoramaApi, PanoramaView, Place } from '../data/api'

export type ColumnSizes = {
  readonly widths: ReadonlyMap<string, number>
  readonly resize: (id: string, width: number) => void
}

export type TableProps = {
  readonly api: PanoramaApi
  readonly view: PanoramaView
  readonly opened: Place | undefined
  readonly onOpen: (place: Place) => void
  // Only for a view with particular items, and people who may change it.
  readonly onRemove:
    ((places: readonly Place[], title: string | undefined) => void) | undefined
  readonly focusRef: ReturnType<typeof useListFocus>['attach']
  readonly onRefresh: () => void
}
