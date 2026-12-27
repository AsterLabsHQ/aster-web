import { selectionCommands } from '../bulk/registry'
import { createPart } from '../part'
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
  readonly selection?: (ids: ReadonlySet<string>) => { recordIds: string[] }
  readonly dialog: Part<ListCommandContext>
}
const fields = () => import('../bulk/edit')
const workflow = () => import('../bulk/workflow-dialog')
export const selections = selectionCommands({
  fields: createPart(fields),
  assign: defer(async () => (await fields()).AssignToMe),
  workflow: createPart(workflow),
  finish: defer(async () => (await workflow()).MarkDone),
  lifecycle: createPart(() => import('../bulk/lifecycle')),
})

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
