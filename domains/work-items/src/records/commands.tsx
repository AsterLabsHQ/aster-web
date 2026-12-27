import type { SelectionRules } from '../bulk/selection'
import { useBulkLabels } from '../bulk/labels'
import type { SelectionCommand } from '../bulk/registry'
import { useBatches } from '../bulk/jobs/watch'
import type { ActiveList, Editors } from '../bulk/context'
import type { RecordWindows } from './use-windows'
import { selectedRows } from './selection'
import { useMessages } from '@aster/i18n/work-items'
import {
  Menu,
  MenuItem,
  useOpening,
  useToast,
  type BulkAction,
  type MenuProps,
  type useListFocus,
} from '@aster/ui'
import { useRef, useState } from 'react'
import { exportQuery } from '../export/list'
import { selections } from '../bulk/selections'
import { commands, type Command } from './registry'
import { PartLoader } from '../part-loader'
import type { RecordQuestion } from '../record/api'
import type { WorkItemSchema } from '../types'

import type { Target, ListCommandContext } from './command-context'

export function useListCommands(
  api: ListCommandContext['api'] & Editors,
  schema: WorkItemSchema,
  readOnly: boolean,
  canCreate: boolean,
  question: RecordQuestion,
  windows: RecordWindows,
  listFocus: ReturnType<typeof useListFocus>,
  details: Pick<ActiveList, 'type' | 'page' | 'members'>,
) {
  const t = useMessages()
  const { labelOf, history, busyLabel } = useBulkLabels()
  const toast = useToast()
  const focus = listFocus.ref
  const { projectId } = question
  const { total, shown: answered } = windows
  const [reselect, select] = useState<readonly string[]>()
  const jobs = useBatches({
    api: api.bulk,
    projectId,
    watch: api.watch,
    linkTo: api.linkTo,
    focus,
    select,
    name: (id) => windows.visible(id)?.title,
  })
  type Opening = {
    command: SelectionCommand
    rows: ActiveList['rows']
    configRevision: number
    clear: (ids: readonly string[]) => void
  }
  const [fresh, setFresh] = useState<
    Pick<Opening, 'rows' | 'configRevision'> & { opening: number }
  >()
  const { start: open, now: bulk } = useOpening<Opening>()
  const [dialogNumber, reveal] = useState<number>()
  const more = useRef<NonNullable<MenuProps['triggerRef']>['current']>(null)
  const { start, now } = useOpening<{ command: Command; target: Target }>()
  const available = commands
    .filter((command) => command.allowed(readOnly, canCreate))
    .toSorted((a, b) => a.order - b.order)
  const label = t('listActions')
  const selection: SelectionRules = {
    busyText:
      bulk?.open === true &&
      bulk.value.command.prepare &&
      bulk.number !== dialogNumber
        ? busyLabel(bulk.value.command.text)
        : undefined,
    reselect,
    consumed: () => {
      select(undefined)
    },
    refresh: windows.refresh,
    viewRevision: windows.grouped?.viewRevision ?? windows.latest?.viewRevision,
    configRevision: windows.configRevision,
    pin: (signal) =>
      answered
        ? api.bulk.select(projectId, exportQuery(answered), signal)
        : Promise.resolve('failed'),
    read: (picked, current) => selectedRows(windows, picked, current),
    actions: (rows, clear) => {
      const configRevision = windows.configRevision
      if (!answered || configRevision === undefined || !rows.length) return []
      const query = exportQuery(answered)
      const actions: BulkAction[] = []
      if (!readOnly)
        for (const command of selections) {
          if (!command.offered({ source: 'list', rows, schema })) continue
          actions.push({
            id: command.id,
            label: labelOf(command.text),
            icon: command.icon,
            group: command.group,
            tone: command.destructive ? 'destructive' : undefined,
            onSelect: () => {
              if (bulk?.open === true) return
              setFresh(undefined)
              open({ command, rows, configRevision, clear }, focus)
            },
          })
        }
      const pickedRows = new Set(rows.map((row) => row.id))
      for (const command of available) {
        const picked = command.selection?.(pickedRows)
        if (picked)
          actions.push({
            id: command.text,
            icon: command.icon,
            group: 'files',
            label: t(command.text),
            onSelect: () => {
              start(
                {
                  command,
                  target: { ...picked, selected: true, query, total },
                },
                focus,
              )
            },
          })
      }
      return actions
    },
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
              answered !== undefined &&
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
      {!readOnly && (
        <MenuItem icon="Clock" onSelect={jobs.inspect}>
          {history}
        </MenuItem>
      )}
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
        fields: schema.fields,
        canCreate,
        canUpdate: !readOnly,
        open: now.open,
        onClose: now.onClose,
        onClosed: now.onClosed,
        returnFocus: now.returnFocus,
      }}
    />
  )
  function bulkDialog() {
    if (!bulk) return
    const { command, clear } = bulk.value
    const { number: opening, onClosed } = bulk
    const { rows, configRevision } =
      fresh?.opening === opening ? fresh : bulk.value
    async function latest() {
      await windows.refresh()
      return selectedRows(
        windows,
        { mode: 'some', ids: new Set(rows.map((row) => row.id)) },
        undefined,
        false,
        true,
      )
    }
    async function read() {
      const next = await latest().catch(() => undefined)
      const revision = windows.newest()?.configRevision
      if (next !== undefined && next.length > 0 && revision !== undefined)
        return { opening, rows: next, configRevision: revision }
      return
    }
    async function reload() {
      const next = await read()
      if (next) setFresh(next)
      return next !== undefined
    }
    function finish() {
      setFresh(undefined)
      onClosed()
      listFocus.focus()
    }
    function loadFailed(title: string) {
      toast.show({ tone: 'destructive', title })
      finish()
    }
    const quick = command.prepare
      ? {
          automatic: fresh?.opening !== opening,
          reveal: () => {
            reveal(opening)
          },
          read,
          finish: () => {
            clear(rows.map((row) => row.id))
            finish()
          },
        }
      : undefined
    return (
      <PartLoader
        key={bulk.number}
        part={command.prepare ?? command.dialog}
        onLoadFailed={quick ? loadFailed : undefined}
        context={{
          quick,
          api,
          projectId,
          configRevision,
          items: rows,
          deleted: false,
          ...(command.group === 'lifecycle'
            ? { mode: command.id }
            : { mode: command.id, list: { ...details, api, schema, rows } }),
          title: labelOf(command.text),
          start: jobs.start,
          onSuccess: clear,
          reload,
          open: bulk.open,
          onClose: bulk.onClose,
          onClosed: () => {
            setFresh((current) =>
              current?.opening === opening ? undefined : current,
            )
            onClosed()
          },
          returnFocus: bulk.returnFocus,
        }}
      />
    )
  }
  return {
    selection,
    menu,
    dialog: (
      <>
        {dialog}
        {bulkDialog()}
      </>
    ),
  }
}
