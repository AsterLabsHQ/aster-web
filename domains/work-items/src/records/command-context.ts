import type { FormDialogProps } from '@aster/ui'
import type { RecordQuestion, RecordsApi } from '../record/api'
import type { ExportApi } from '../export/api'
import type { ImportApi } from '../import/api'
import type { WorkItemSchema } from '../types'
export type Target = {
  readonly query: Omit<RecordQuestion, 'projectId' | 'fieldIds'>
  readonly total: number | undefined
  readonly selected: boolean
  readonly recordIds: string[] | undefined
}
export type ListCommandContext = Target & {
  readonly api: Pick<RecordsApi, 'readCreateForm'> & {
    readonly exports: ExportApi
    readonly imports: ImportApi
  }
  readonly projectId: string
  readonly fields: WorkItemSchema['fields']
  readonly canCreate: boolean
  readonly canUpdate: boolean
  readonly open: boolean
  readonly returnFocus: FormDialogProps['returnFocus']
  readonly onClose: () => void
  readonly onClosed: () => void
}
