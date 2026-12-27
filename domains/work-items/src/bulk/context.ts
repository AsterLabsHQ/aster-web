import type { FormDialogProps, NavTarget } from '@aster/ui'
import type {
  RecordMember,
  RecordRow,
  RecordsApi,
  RecordType,
} from '../record/api'
import type { WorkItemSchema } from '../types'
import type { FilesApi } from '../files/api'
import type { NodesApi } from '../nodes/api'
import type { EditorPage } from '../fields/kind'
import type { BatchJob, BulkApi, LifecycleAction, BatchItem } from './api'
import type { ExportApi } from '../export/api'

export type Operations = Pick<RecordsApi, 'newKey'> & {
  readonly bulk: BulkApi
  readonly watch: ExportApi['watch']
  readonly linkTo: (id: string) => NavTarget
}

export type Editors = Pick<RecordsApi, 'readStep'> &
  Operations & {
    readonly files: FilesApi
    readonly nodes: Pick<NodesApi, 'read'>
  }

export type ActiveList = {
  readonly rows: readonly RecordRow[]
  readonly api: Editors
  readonly page: EditorPage
  readonly schema: WorkItemSchema
  readonly type: RecordType
  readonly members: readonly RecordMember[]
}
export type TargetItem = BatchItem & {
  readonly title: string
  readonly displayCode?: string | undefined
  readonly statusName?: string
}
export type Session = {
  readonly title: string
  readonly api: Operations
  readonly projectId: string
  readonly configRevision: number
  readonly items: readonly TargetItem[]
  readonly reload: () => Promise<boolean>
  readonly deleted: boolean
  readonly start: (job: BatchJob) => void
  readonly onSuccess: (ids: readonly string[]) => void
  readonly open: boolean
  readonly onClose: () => void
  readonly onClosed: () => void
  readonly returnFocus: FormDialogProps['returnFocus']
}
export type QuickAction = {
  readonly automatic: boolean
  readonly reveal: () => void
  readonly finish: () => void
  readonly read: () => Promise<Pick<ActiveList, 'rows'> | undefined>
}
export type CommandContext = Session & {
  readonly quick?: QuickAction | undefined
} & (
    | { readonly mode: LifecycleAction }
    | {
        readonly mode: 'update' | 'mine' | 'done' | 'status' | 'node'
        readonly list: ActiveList
      }
  )
