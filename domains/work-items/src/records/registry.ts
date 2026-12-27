import type { GridSelection } from '@aster/grid'
import type { Message } from '@aster/i18n/work-items'
import { defer } from '@aster/platform'
import type { IconName } from '@aster/ui/icons'
import { exportSelection } from '../export/list'
import type { Part } from '../part'
import type { ListCommandContext } from './command-context'

export type Command = {
  readonly icon: IconName
  readonly text: Message
  readonly order: number
  readonly allowed: (readOnly: boolean, canCreate: boolean) => boolean
  readonly selection?: (
    selection: GridSelection,
  ) => { recordIds: string[] | undefined } | undefined
  readonly dialog: Part<ListCommandContext>
}
export const commands: readonly Command[] = [
  {
    icon: 'Download',
    text: 'exportTitle',
    order: 10,
    // Project editing rights do not tell us the member's export grants.
    allowed: () => true,
    selection: exportSelection,
    dialog: defer(async () => (await import('../export/dialog')).ExportDialog),
  },
  {
    icon: 'FileText',
    text: 'importTitle',
    order: 20,
    allowed: (readOnly, canCreate) => canCreate || !readOnly,
    dialog: defer(async () => (await import('../import/dialog')).ImportDialog),
  },
]
