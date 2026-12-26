import {
  createHistory,
  invertCells,
  type GridCellCommit,
  type GridCommit,
  type GridCommitErrorContext,
  type GridSkipped,
} from '@aster/grid'
import { useMessages } from '@aster/i18n/work-items'
import { useToast } from '@aster/ui'
import { useState } from 'react'
import { usePickerLabels } from '../picker-labels'
import { fieldOf, kindOf } from '../fields'
import type {
  WorkItem,
  WorkItemChange,
  WorkItemField,
  WorkItemSchema,
  WorkItemValue,
} from '../types'
import { datesValue, idsValue, textOf, textValue } from '../values'
import type { ViewContext } from '../view-props'

// What most cells hold. A kind of field that needs another value makes it itself.
function valueIn(cell: GridCellCommit): WorkItemValue | undefined {
  switch (cell.kind) {
    case 'text':
      return textValue(cell.value.trim())
    case 'options-single':
      return idsValue(cell.value === null ? [] : [cell.value])
    case 'options-multiple':
      return idsValue(cell.value)
    case 'person-single':
      return idsValue(cell.value ? [cell.value.memberId] : [])
    case 'person-multiple':
      return idsValue(cell.value.map(({ memberId }) => memberId))
    case 'dateRange':
      return datesValue(cell.value)
  }
}

function valueOf(cell: GridCellCommit, field: WorkItemField | undefined) {
  const own = field && kindOf(field.type).column?.value
  return own ? own(cell) : valueIn(cell)
}

function patchOf(
  schema: WorkItemSchema,
  cell: GridCellCommit,
  before: WorkItemChange['patch'] = {},
): WorkItemChange['patch'] {
  const { columnId } = cell
  if (columnId === 'title' && cell.kind === 'text')
    return { ...before, title: cell.value.trim() }
  if (columnId === 'status') {
    if (cell.kind !== 'options-single' || cell.value === null)
      throw Error('WORK_ITEM_STATUS_REQUIRED')
    return { ...before, status: cell.value }
  }
  return {
    ...before,
    values: new Map(before.values).set(
      columnId,
      valueOf(cell, fieldOf(schema, columnId)),
    ),
  }
}

function changesOf(
  schema: WorkItemSchema,
  cells: readonly GridCellCommit[],
): WorkItemChange[] {
  const patches = new Map<string, WorkItemChange['patch']>()
  for (const cell of cells)
    patches.set(cell.rowId, patchOf(schema, cell, patches.get(cell.rowId)))
  return Array.from(patches, ([id, patch]) => ({ id, patch }))
}

function savedField({ rowId, columnId }: GridCellCommit) {
  return { id: rowId, field: columnId }
}

export function useEditing({
  schema,
  rules,
  saves: { save, state },
}: Pick<ViewContext, 'schema' | 'rules' | 'saves'>) {
  const t = useMessages()
  const { show } = useToast()
  const { labels, directory } = usePickerLabels()
  const [history] = useState(() => createHistory<GridCommit['cells']>())
  // Resolves to the cells that the server took.
  async function send(cells: GridCommit['cells']) {
    const refused = await save(cells.map(savedField), changesOf(schema, cells))
    return cells.filter(
      ({ rowId, columnId }) =>
        !refused.some(({ id, field }) => id === rowId && field === columnId),
    )
  }
  function replay(direction: 'undo' | 'redo') {
    return history.replay(direction, async (cells) => {
      if (cells.some((cell) => state(cell.rowId, cell.columnId) === 'pending'))
        return false
      const wanted = direction === 'undo' ? invertCells(cells) : cells
      return (await send(wanted)).length === wanted.length
    })
  }
  const common = {
    clearLabel: labels.clear,
    removeLabel: (label: string) => t('tagRemove', { label }),
    emptyResultsText: labels.empty,
  }
  return {
    // A cell of one line would lose the breaks of a longer text.
    canEdit: (row: WorkItem, columnId: string) =>
      (rules ? rules.canEdit(row, columnId) : row.readOnly !== true) &&
      !/[\r\n]/.test(textOf(row, columnId)),
    onCommit: async ({ cells }: GridCommit) => {
      const [first, ...others] = await send(cells)
      if (first) history.record([first, ...others])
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
    conflictHintText: t('itemsConflict'),
    editDiscardedText: (header: string) => t('gridDiscarded', { header }),
    formatCommitError: ({
      row,
      header,
      error,
    }: GridCommitErrorContext<WorkItem>) =>
      t('gridCommitError', { record: row.key || row.title, header, error }),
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
