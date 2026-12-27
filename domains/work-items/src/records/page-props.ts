import type { ReactNode } from 'react'
import type { FormDialogProps } from '@aster/ui'
import type { Editors } from '../bulk/context'
import type { ChangesApi } from '../live/api'
import type { RecordListApi, RecordsApi, RecordType } from '../record/api'
import type { OpenedWork } from '../record/opened'
import type { SprintChoicesApi } from '../sprints/choices'
import type { WorkItemDays, WorkItemPreset, WorkItemStart } from '../types'
import type { ListCommandContext } from './command-context'
import type { ViewSelection } from './view-tools'
import type { SavedViewsApi } from './view-types'

export type RecordListPageProps = {
  readonly api: Pick<RecordsApi, 'members' | 'change' | 'newKey' | 'readStep'> &
    RecordListApi &
    SavedViewsApi &
    ChangesApi &
    SprintChoicesApi &
    ListCommandContext['api'] &
    Editors
  readonly views: ViewSelection
  readonly projectId: string
  readonly type: RecordType
  // The version of the project's types that `type` belongs to.
  readonly configRevision: number | undefined
  // The list already knows a newer one.
  readonly onOutdated: () => void
  // This person may not change anything in the project.
  readonly readOnly: boolean
  readonly canCreate: boolean
  // The member who is signed in.
  readonly me: string
  readonly title: string
  readonly mark: ReactNode
  readonly sidebarButton?: ReactNode
  readonly onTitle: (title: string) => void
  // The item in the address.
  readonly opened: string | undefined
  readonly onOpen: (id: string | undefined) => void
  // The dialog for a new item of this type.
  readonly renderNewItem: (state: {
    open: boolean
    day: WorkItemStart['day']
    preset: WorkItemPreset | undefined
    calendarFields: WorkItemDays['calendar']
    onClose: () => void
    onCreated: () => void
    returnFocus: FormDialogProps['returnFocus']
  }) => ReactNode
  // The drawer of an item, with what it needs of its project.
  readonly renderItem: (opened: OpenedWork) => ReactNode
}
