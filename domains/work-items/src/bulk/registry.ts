import type { Message } from '@aster/i18n/bulk'
import type { IconName } from '@aster/ui/icons'
import type { Part } from '../part'
import type { RecordRow } from '../record/api'
import type { WorkItemSchema } from '../types'
import { task } from '../record/definition'
import { allowedStep, soleOwner, unfinished, writable } from '../records/rights'
import type { LifecycleAction } from './api'
import type { CommandContext } from './context'

type Scope =
  | {
      readonly source: 'list'
      readonly rows: readonly RecordRow[]
      readonly schema: WorkItemSchema
    }
  | { readonly source: 'archived' | 'deleted' }
export type SelectionCommand = {
  readonly text: Message
  readonly icon: IconName
  readonly destructive?: true
  readonly offered: (scope: Scope) => boolean
  readonly dialog: Part<CommandContext>
  readonly prepare?: Part<CommandContext>
} & (
  | { readonly group: 'fields'; readonly id: 'update' | 'mine' }
  | { readonly group: 'workflow'; readonly id: 'done' | 'status' | 'node' }
  | { readonly group: 'lifecycle'; readonly id: LifecycleAction }
)
type Editors = Readonly<
  Record<
    'fields' | 'assign' | 'workflow' | 'finish' | 'lifecycle',
    Part<CommandContext>
  >
>

export function selectionCommands(
  dialogs: Editors,
): readonly SelectionCommand[] {
  return [
    {
      id: 'update',
      group: 'fields',
      icon: 'Pencil',
      text: 'jobUpdate',
      dialog: dialogs.fields,
      offered: (scope) =>
        scope.source === 'list' &&
        scope.rows.some(
          (row) => row.actions.update && row.actions.batchUpdate,
        ) &&
        scope.schema.fields.some((field) => field.readOnly !== true),
    },
    {
      id: 'done',
      group: 'workflow',
      icon: 'CircleCheck',
      text: 'bulkMark',
      prepare: dialogs.finish,
      dialog: dialogs.workflow,
      offered: (scope) => {
        if (scope.source !== 'list') return false
        const rows = unfinished(scope.rows)
        return (
          rows.length > 0 &&
          rows.every((row) =>
            row.targets.some(({ status }) => {
              const target = scope.schema.statuses.find(
                (one) => one.id === status,
              )
              // A non-default workflow can have its own finished statuses.
              return (
                (row.hasNewWorkflowVersion === true ||
                  !target ||
                  target.done) &&
                allowedStep(row, status, true) !== undefined
              )
            }),
          )
        )
      },
    },
    {
      id: 'mine',
      group: 'fields',
      icon: 'User',
      text: 'bulkAssignMe',
      prepare: dialogs.assign,
      dialog: dialogs.fields,
      offered: (scope) =>
        scope.source === 'list' &&
        scope.schema.roles.owner === task.owner &&
        scope.rows.every(
          (row) =>
            soleOwner(row, scope.schema.people.me) ||
            (row.actions.batchUpdate && writable(row, task.owner)),
        ),
    },
    {
      id: 'status',
      group: 'workflow',
      icon: 'ArrowRight',
      text: 'jobTransition',
      dialog: dialogs.workflow,
      offered: (scope) =>
        scope.source === 'list' &&
        scope.rows.some((row) =>
          row.targets.some((target) => allowedStep(row, target.status, true)),
        ),
    },
    {
      id: 'node',
      group: 'workflow',
      icon: 'GitBranch',
      text: 'bulkNode',
      dialog: dialogs.workflow,
      offered: (scope) =>
        scope.source === 'list' &&
        scope.rows.some(
          (row) =>
            row.actions.batchUpdate &&
            row.batchAllowed &&
            row.nodeTargets?.some((one) => one.allowed) === true,
        ),
    },
    {
      id: 'archive',
      group: 'lifecycle',
      icon: 'Archive',
      text: 'jobArchive',
      dialog: dialogs.lifecycle,
      offered: (scope) =>
        scope.source === 'list' &&
        scope.rows.some(
          (row) => row.actions.batchUpdate && row.actions.archive === true,
        ),
    },
    {
      id: 'restore',
      group: 'lifecycle',
      icon: 'Reply',
      text: 'bulkRestore',
      dialog: dialogs.lifecycle,
      offered: (scope) => scope.source === 'archived',
    },
    {
      id: 'recover',
      group: 'lifecycle',
      icon: 'Reply',
      text: 'bulkRecover',
      dialog: dialogs.lifecycle,
      offered: (scope) => scope.source === 'deleted',
    },
    {
      id: 'delete',
      group: 'lifecycle',
      icon: 'Trash',
      text: 'jobDelete',
      destructive: true,
      dialog: dialogs.lifecycle,
      offered: (scope) =>
        scope.source === 'archived' ||
        (scope.source === 'list' &&
          scope.rows.some(
            (row) => row.actions.batchUpdate && row.actions.delete === true,
          )),
    },
  ]
}
