import {
  createHistory,
  invertCells,
  type GridCellCommit,
  type GridCommit,
  type GridCommitErrorContext,
  type GridSkipped,
} from '@aster/grid'
import { useMessages } from '@aster/i18n'
import { useToast } from '@aster/ui'
import { useState } from 'react'
import { usePickerLabels } from '../picker-labels'
import type { WorkItem, WorkItemChange } from '../types'
import { useSaves } from '../use-saves'
import type { ViewContext } from '../view-props'

function patchOf(cell: GridCellCommit): WorkItemChange['patch'] {
  switch (cell.kind) {
    case 'text':
      return cell.columnId === 'estimate'
        ? { estimate: cell.value === '' ? undefined : cell.value }
        : { title: cell.value.trim() }
    case 'options-single':
      if (cell.columnId === 'priority')
        return { priority: cell.value ?? undefined }
      if (cell.value === null) throw Error('WORK_ITEM_STATUS_REQUIRED')
      return { status: cell.value }
    case 'options-multiple':
      return { labels: cell.value }
    case 'person-single':
      return { owner: cell.value?.memberId }
    case 'dateRange':
      return { start: cell.value.start, due: cell.value.end }
    case 'person-multiple':
      throw Error('WORK_ITEM_COLUMN_UNKNOWN')
  }
}

function changesOf(cells: readonly GridCellCommit[]): WorkItemChange[] {
  const patches = new Map<string, WorkItemChange['patch']>()
  for (const cell of cells)
    patches.set(cell.rowId, { ...patches.get(cell.rowId), ...patchOf(cell) })
  return Array.from(patches, ([id, patch]) => ({ id, patch }))
}

function fieldOf({ rowId, columnId }: GridCellCommit) {
  return { id: rowId, field: columnId }
}

export function useEditing(onChange: ViewContext['onChange']) {
  const t = useMessages()
  const { show } = useToast()
  const { labels, directory } = usePickerLabels()
  const { save, state } = useSaves(onChange)
  const [history] = useState(() => createHistory<GridCommit['cells']>())
  function send(cells: GridCommit['cells']) {
    return save(cells.map(fieldOf), changesOf(cells))
  }
  const [replaying, setReplaying] = useState(false)
  async function replay(direction: 'undo' | 'redo') {
    if (replaying) return
    const cells = direction === 'undo' ? history.undo() : history.redo()
    if (!cells) return
    setReplaying(true)
    // A step that cannot run now, or is refused, stays the next one.
    const done =
      cells.every((cell) => state(cell.rowId, cell.columnId) !== 'pending') &&
      (await send(direction === 'undo' ? invertCells(cells) : cells))
    if (!done) {
      if (direction === 'undo') history.redo()
      else history.undo()
    }
    setReplaying(false)
  }
  const common = {
    clearLabel: labels.clear,
    removeLabel: (label: string) => t('tagRemove', { label }),
    emptyResultsText: labels.empty,
  }
  return {
    canEdit: () => true,
    onCommit: async ({ cells }: GridCommit) => {
      if (await send(cells)) history.record(cells)
    },
    onSkip: ({ cells, outside, unreadable }: GridSkipped) => {
      show({
        tone: 'warning',
        title: unreadable
          ? t('gridUnreadable')
          : t('gridSkipped', { count: cells.length + outside }),
      })
    },
    onUndo: () => {
      void replay('undo')
    },
    onRedo: () => {
      void replay('redo')
    },
    cellStatus: state,
    pasteLabels: { resolving: t('gridResolving'), cancel: t('gridCancel') },
    pendingLabel: t('gridSaving'),
    conflictHintText: t('gridConflictHint'),
    editDiscardedText: (header: string) => t('gridDiscarded', { header }),
    formatCommitError: ({
      row,
      header,
      error,
    }: GridCommitErrorContext<WorkItem>) =>
      t('gridCommitError', { record: row.key, header, error }),
    editLabels: {
      options: { ...common, filterPlaceholder: labels.search },
      person: {
        ...common,
        filterPlaceholder: directory.search,
        searchingText: directory.searching,
        searchErrorText: directory.failed,
      },
    },
  }
}
