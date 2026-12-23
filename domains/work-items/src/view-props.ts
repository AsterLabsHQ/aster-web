import type { TimelineScale } from '@aster/timeline'
import type { useListFocus } from '@aster/ui'
import type { WorkItemsSource } from './types'
import type { Saves } from './use-saves'

export type ViewContext = Omit<
  WorkItemsSource,
  'view' | 'onViewChange' | 'busy' | 'detail' | 'onOpen' | 'onChange'
> & {
  readonly saves: Saves
  readonly opened: string | undefined
  readonly onOpen: (id: string) => void
  readonly focusRef: ReturnType<typeof useListFocus>['attach']
  readonly scale: TimelineScale
  readonly onScaleChange: (scale: TimelineScale) => void
}

export type ViewProps = { readonly context: ViewContext }
