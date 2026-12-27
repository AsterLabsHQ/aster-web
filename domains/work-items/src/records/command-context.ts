import type { FormDialogProps } from '@aster/ui'
import type { RecordQuestion } from '../record/api'
import type { ExportApi } from '../export/api'
export type Target = {
  readonly query: Omit<RecordQuestion, 'projectId' | 'fieldIds'>
  readonly total: number | undefined
  readonly selected: boolean
  readonly recordIds: string[] | undefined
}
export type ListCommandContext = Target & {
  readonly api: { readonly exports: ExportApi }
  readonly projectId: string
  readonly columns: { id: string; name: string }[]
  readonly visible: string[]
  readonly open: boolean
  readonly returnFocus: FormDialogProps['returnFocus']
  readonly onClose: () => void
  readonly onClosed: () => void
}
