import {
  clearSelection,
  selectedCount,
  type BulkAction,
  type GridBulkBar,
  type GridSelection,
} from '@aster/grid'
import { useMessages } from '@aster/i18n'
import { useToast } from '@aster/ui'
import { useState } from 'react'
import type { WorkItemChange } from '../types'
import type { ViewContext } from '../view-props'

export function useSelection(
  key: string,
  itemCount: number,
  { schema, onBulkChange }: Pick<ViewContext, 'schema' | 'onBulkChange'>,
) {
  const t = useMessages()
  const { show } = useToast()
  const [shown, setShown] = useState(key)
  const [selection, onSelectionChange] = useState<GridSelection>(clearSelection)
  const [busy, setBusy] = useState(false)
  if (shown !== key) {
    setShown(key)
    if (selection.mode === 'all') onSelectionChange(clearSelection())
  }
  const count = selectedCount(selection, itemCount)
  async function change(patch: WorkItemChange['patch']) {
    setBusy(true)
    const error = await onBulkChange(selection, patch)
    setBusy(false)
    if (error === undefined) {
      onSelectionChange(clearSelection())
      show({ tone: 'success', title: t('itemsChanged', { count }) })
    } else
      show({ tone: 'destructive', title: t('itemsNotChanged'), detail: error })
  }
  function action(
    id: string,
    label: string,
    icon: BulkAction['icon'],
    patch: WorkItemChange['patch'],
  ): BulkAction {
    return {
      id,
      label,
      icon,
      onSelect: () => {
        void change(patch)
      },
    }
  }
  const done = schema.statuses.find((status) => status.done)
  const mine = action('mine', t('itemsAssignMe'), 'User', {
    owner: schema.people.me,
  })
  const bulkBar: GridBulkBar = {
    label: t('bulkLabel'),
    moreLabel: t('bulkMore'),
    clearLabel: t('gridClearSelection'),
    countText:
      selection.mode === 'all' && selection.except.size === 0
        ? t('bulkAll', { count })
        : t('bulkSelected', { count }),
    busyText: busy ? t('bulkBusy') : undefined,
    actions: done
      ? [
          action('done', t('bulkDone'), 'CircleCheck', { status: done.id }),
          mine,
        ]
      : [mine],
  }
  return { selection, onSelectionChange, bulkBar }
}
