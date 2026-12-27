import { selectedCount, type BulkAction, type GridBulkBar } from '@aster/grid'
import { useMessages } from '@aster/i18n/work-items'
import { useToast } from '@aster/ui'
import { useState } from 'react'
import { usePicked } from '../bulk/selection'
import type { WorkItemChange } from '../types'
import { fieldOf } from '../fields'
import { useRefusalToast } from '../use-saves'
import { idsValue } from '../values'
import type { ViewContext } from '../view-props'

export function useSelection(
  key: string,
  itemCount: number,
  {
    schema,
    onBulkChange,
    rules,
  }: Pick<ViewContext, 'schema' | 'onBulkChange' | 'rules'>,
  revision?: string | number,
) {
  const t = useMessages()
  const { show } = useToast()
  const answer = useRefusalToast(t('itemsNotChanged'))
  const picked = usePicked(key, itemCount, revision, rules?.selection)
  const { selection, onSelectionChange } = picked
  const [busy, setBusy] = useState(false)
  const count = selectedCount(selection, itemCount)
  async function change(patch: WorkItemChange['patch']) {
    if (!onBulkChange) return
    setBusy(true)
    const error = await answer(onBulkChange(selection, patch))
    setBusy(false)
    if (error === undefined) {
      picked.clearIfCurrent()
      show({
        tone: 'success',
        title: t('itemsChanged', {
          count,
        }),
      })
    }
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
  const owner = fieldOf(schema, schema.roles.owner)
  const actions: BulkAction[] = []
  if (onBulkChange && done && count > 0)
    actions.push(
      action('done', t('bulkDone'), 'CircleCheck', { status: done.id }),
    )
  if (onBulkChange && owner && owner.readOnly !== true)
    actions.push(
      action('mine', t('itemsAssignMe'), 'User', {
        values: new Map([[owner.id, idsValue([schema.people.me])]]),
      }),
    )
  actions.push(...picked.actions)
  const bulkBar: GridBulkBar = {
    label: t('bulkLabel'),
    moreLabel: rules ? picked.more : t('bulkMore'),
    clearLabel: t('gridClearSelection'),
    countText:
      picked.countText ??
      (picked.all || (selection.mode === 'all' && selection.except.size === 0)
        ? t('bulkAll', { count })
        : t('bulkSelected', { count })),
    busyText: busy ? t('itemsUpdating') : picked.busyText,
    actions,
  }
  return { selection, onSelectionChange, bulkBar }
}
