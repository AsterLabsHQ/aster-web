import {
  selectedCount,
  type BulkAction,
  type GridBulkBar,
  type GridSelection,
} from '@aster/grid'
import type { useMessages } from '@aster/i18n/stories'
import { useState } from 'react'

function empty(): GridSelection {
  return { mode: 'some', ids: new Set() }
}

export function useRowSelection(resultKey: string) {
  const [key, setKey] = useState(resultKey)
  const [selection, onSelectionChange] = useState(empty)
  if (key !== resultKey) {
    setKey(resultKey)
    if (selection.mode === 'all') onSelectionChange(empty())
  }
  return { selection, onSelectionChange }
}

export function hiddenItem(row: number) {
  return row % 4 === 3
}

export function bulkActions(
  t: ReturnType<typeof useMessages>,
  selection: GridSelection,
  itemCount: number,
  report: (notice: string) => void,
  demo?: {
    filtered: boolean
    busy: boolean
    start: () => void
    clear: () => void
  },
  onDone?: () => void,
): GridBulkBar {
  const count = selectedCount(selection, itemCount)
  let hidden = 0
  if (demo?.filtered === true && selection.mode === 'some') {
    for (const id of selection.ids) if (hiddenItem(Number(id))) hidden++
  }
  function action(
    id: string,
    label: string,
    icon: BulkAction['icon'],
    run?: () => void,
  ): BulkAction {
    return {
      id,
      label,
      icon,
      onSelect: () => {
        report(
          selection.mode === 'some'
            ? t('bulkIds', {
                action: label,
                ids: [...selection.ids].join(', '),
              })
            : t('bulkExcept', {
                action: label,
                ids:
                  selection.except.size === 0
                    ? t('bulkNone')
                    : [...selection.except].join(', '),
              }),
        )
        run?.()
      },
    }
  }
  const assign = action('assign', t('bulkAssign'), 'Pencil')
  const done = action('done', t('bulkDone'), 'CircleCheck', onDone)
  return {
    label: t('bulkLabel'),
    moreLabel: t('bulkMore'),
    clearLabel: t('gridClearSelection'),
    countText:
      selection.mode === 'all' && selection.except.size === 0
        ? t('bulkAll', { count })
        : hidden > 0
          ? t('bulkHidden', { count, hidden })
          : t('bulkSelected', { count }),
    busyText: demo?.busy === true ? t('bulkBusy') : undefined,
    actions: demo
      ? [
          assign,
          action('export', t('bulkExport'), 'FileText', demo.start),
          {
            ...action('move', t('bulkMove'), 'ArrowUpDown'),
            disabledReason: t('bulkDisabled'),
          },
          done,
          action('tag', t('bulkTag'), 'Bookmark'),
          action('copy', t('bulkCopy'), 'Link'),
          {
            ...action('delete', t('bulkDelete'), 'X', demo.clear),
            tone: 'destructive',
          },
        ]
      : [assign, done],
  }
}
