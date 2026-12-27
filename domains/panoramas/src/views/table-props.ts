import type { useListFocus } from '@aster/ui'
import type {
  PanoramaApi,
  PanoramaItem,
  PanoramaView,
  Place,
} from '../data/api'

export type ColumnSizes = {
  readonly widths: ReadonlyMap<string, number>
  readonly resize: (id: string, width: number) => void
}

export type TableProps = {
  readonly api: PanoramaApi
  readonly view: PanoramaView
  readonly opened: Place | undefined
  readonly onOpen: (place: Place) => void
  readonly onRemove: (item: PanoramaItem) => void
  readonly focusRef: ReturnType<typeof useListFocus>['attach']
  readonly onRefresh: () => void
}
