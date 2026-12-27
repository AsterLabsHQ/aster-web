import type { EntryIconKey, ReturnFocus } from '@aster/ui'
import type { ChangeTypeApi } from '../change-type/api'
import type { CopyApi } from '../copy/api'
import type { FilesApi } from '../files/api'
import type { Relation } from '../links/api'
import type {
  RecordsApi,
  LifecycleApi,
  RecordPlace,
  RecordType,
  RecordDetail,
} from './api'
import type { RecordQueue } from './use-record'

export type ItemApi = RecordsApi &
  LifecycleApi &
  CopyApi &
  ChangeTypeApi & { readonly files: FilesApi }

export type ItemActions = {
  readonly api: ItemApi
  readonly place: RecordPlace
  readonly queue: RecordQueue
  readonly onChanged?: (() => void) | undefined
}

export type CommandProject = {
  readonly types: readonly (RecordType & {
    readonly icon?: EntryIconKey | undefined
  })[]
  readonly relations: readonly Relation[]
  readonly onOpenItem: (id: string) => void
  readonly canCreate: (typeId: string) => boolean
  readonly me: string
}

export type CommandDialogProps = {
  readonly item: ItemActions
  readonly detail: RecordDetail
  readonly project: CommandProject
  readonly dialog: {
    readonly open: boolean
    readonly returnFocus: ReturnFocus
    readonly onClose: () => void
    readonly onClosed: () => void
  }
}
