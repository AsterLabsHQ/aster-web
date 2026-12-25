import type { useListFocus } from '@aster/ui'
import type { WorkItemBoard, WorkItemDays, WorkItemsSource } from './types'
import type { Saves } from './use-saves'
import type { ViewLooks } from './view-looks'

export type ViewContext = Omit<
  WorkItemsSource,
  'view' | 'onViewChange' | 'busy' | 'detail' | 'onOpen' | 'onChange'
> & {
  readonly saves: Saves
  readonly opened: string | undefined
  readonly onOpen: (id: string) => void
  readonly focusRef: ReturnType<typeof useListFocus>['attach']
  readonly looks: ViewLooks
}

export type ViewProps = { readonly context: ViewContext }
export type BoardContext = ViewContext & { readonly board: WorkItemBoard }
export type DaysContext = ViewContext & { readonly days: WorkItemDays }
