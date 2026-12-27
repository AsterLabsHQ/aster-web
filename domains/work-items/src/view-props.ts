import type { BulkAction, useListFocus } from '@aster/ui'
import type { GridSelection } from '@aster/grid'
import type {
  WorkItem,
  WorkItemBoard,
  WorkItemDays,
  WorkItemsSource,
  WorkItemStatus,
} from './types'
import type { Saves } from './use-saves'
import type { ViewLooks } from './view-preferences'

export type ListRules = {
  readonly actions?: (selection: GridSelection) => readonly BulkAction[]
  readonly current: (item: WorkItem) => WorkItemStatus
  readonly canEdit: (item: WorkItem, field: string) => boolean
  readonly selection: (
    picked: GridSelection,
    current: () => boolean,
  ) => Promise<{ toFinish: number; mine: boolean }>
}

export type ViewContext = Omit<
  WorkItemsSource,
  'view' | 'onViewChange' | 'busy' | 'detail' | 'onOpen' | 'onChange'
> & {
  readonly rules?: ListRules | undefined
  readonly saves: Saves
  readonly opened: string | undefined
  readonly onOpen: (id: string) => void
  readonly focusRef: ReturnType<typeof useListFocus>['attach']
  readonly looks: ViewLooks
}

export function currentStatus(
  item: WorkItem,
  { schema, rules }: Pick<ViewContext, 'schema' | 'rules'>,
) {
  return rules
    ? rules.current(item)
    : schema.statuses.find(({ id }) => id === item.status)
}

export type ViewProps = { readonly context: ViewContext }
export type BoardContext = ViewContext & { readonly board: WorkItemBoard }
export type DaysContext = ViewContext & { readonly days: WorkItemDays }
