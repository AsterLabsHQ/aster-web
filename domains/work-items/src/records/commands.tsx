import type { GridSelection } from '@aster/grid'
import { useMessages } from '@aster/i18n/work-items'
import {
  Menu,
  MenuItem,
  useOpening,
  type BulkAction,
  type MenuProps,
  type FormDialogProps,
} from '@aster/ui'
import { useRef } from 'react'
import { exportColumns, exportQuery } from '../export/list'
import { commands, type Command } from './registry'
import { PartLoader } from '../part-loader'
import type { RecordQuestion } from '../record/api'
import type { WorkItemSchema } from '../types'

import type { Target, ListCommandContext } from './command-context'

export function useListCommands(
  api: ListCommandContext['api'],
  schema: WorkItemSchema,
  readOnly: boolean,
  question: RecordQuestion,
  answered: RecordQuestion | undefined,
  total: number | undefined,
  focus: FormDialogProps['returnFocus'],
) {
  const t = useMessages()
  const more = useRef<NonNullable<MenuProps['triggerRef']>['current']>(null)
  const { start, now } = useOpening<{ command: Command; target: Target }>()
  const available = commands
    .filter((command) => command.allowed(readOnly))
    .toSorted((a, b) => a.order - b.order)
  const label = t('listActions')
  function actions(selection: GridSelection): BulkAction[] {
    if (!answered) return []
    const query = exportQuery(answered)
    return available.flatMap((command) => {
      const picked = command.selection?.(selection)
      if (!picked) return []
      return [
        {
          id: command.text,
          icon: command.icon,
          label: t(command.text),
          onSelect: () => {
            start(
              { command, target: { ...picked, selected: true, query, total } },
              focus,
            )
          },
        },
      ]
    })
  }
  const menu = available.length > 0 && (
    <Menu
      label={label}
      align="end"
      triggerRef={more}
      trigger={{ iconOnly: true, icon: 'Ellipsis', label }}
    >
      {available.map((command) => (
        <MenuItem
          key={command.text}
          icon={command.icon}
          onSelect={() => {
            const query = exportQuery(question)
            const same =
              answered &&
              JSON.stringify(exportQuery(answered)) === JSON.stringify(query)
            start(
              {
                command,
                target: {
                  query,
                  total: same ? total : undefined,
                  selected: false,
                  recordIds: undefined,
                },
              },
              more,
            )
          }}
        >
          {t(command.text)}
        </MenuItem>
      ))}
    </Menu>
  )
  const dialog = now && (
    <PartLoader
      key={now.number}
      part={now.value.command.dialog}
      context={{
        ...now.value.target,
        api,
        projectId: question.projectId,
        ...exportColumns(schema.fields, {
          title: t('gridTitle'),
          status: t('gridStatus'),
          code: t('gridId'),
          id: t('exportId'),
          type: t('exportType'),
          parent: t('exportParent'),
          owner: t('gridOwner'),
          schedule: t('gridSchedule'),
        }),
        open: now.open,
        onClose: now.onClose,
        onClosed: now.onClosed,
        returnFocus: now.returnFocus,
      }}
    />
  )
  return { actions, menu, dialog }
}
