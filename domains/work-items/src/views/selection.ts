import {
  clearSelection,
  selectedCount,
  type BulkAction,
  type GridBulkBar,
  type GridSelection,
} from '@aster/grid'
import { useMessages } from '@aster/i18n/work-items'
import { useToast } from '@aster/ui'
import { useEffect, useEffectEvent, useState } from 'react'
import type { WorkItemChange } from '../types'
import { fieldOf } from '../fields'
import { useRefusalToast } from '../use-saves'
import { idsValue } from '../values'
import type { ViewContext } from '../view-props'

function same(a: GridSelection, b: GridSelection) {
  const [first, second] = [a, b].map((one) =>
    one.mode === 'some' ? one.ids : one.except,
  )
  return (
    a.mode === b.mode &&
    first?.size === second?.size &&
    Array.from(first ?? []).every((id) => second?.has(id) === true)
  )
}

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
  const [shown, setShown] = useState(key)
  const [selection, onSelectionChange] = useState<GridSelection>(clearSelection)
  const [busy, setBusy] = useState(false)
  if (shown !== key) {
    setShown(key)
    if (selection.mode === 'all') onSelectionChange(clearSelection())
  }
  const count = selectedCount(selection, itemCount)
  const [allowed, setAllowed] = useState<{
    selection: GridSelection
    key: string
    revision: string | number | undefined
    toFinish: number
    mine: boolean
  }>()
  const check = useEffectEvent((current: () => boolean) =>
    rules?.selection(selection, current),
  )
  const needsCheck =
    rules !== undefined && onBulkChange !== undefined && count > 0
  useEffect(() => {
    if (!needsCheck) return
    let current = true
    void check(() => current)?.then(
      (actions) => {
        if (current) setAllowed({ selection, key, revision, ...actions })
      },
      () => {
        if (current) setAllowed(undefined)
      },
    )
    return () => {
      current = false
    }
  }, [needsCheck, selection, key, revision])
  const grants =
    allowed?.selection === selection &&
    allowed.key === key &&
    allowed.revision === revision
      ? allowed
      : undefined
  const toFinish = rules ? (grants?.toFinish ?? 0) : count
  async function change(patch: WorkItemChange['patch']) {
    if (!onBulkChange) return
    setBusy(true)
    const error = await answer(onBulkChange(selection, patch))
    setBusy(false)
    if (error === undefined) {
      // Rows that the person checked meanwhile stay checked.
      onSelectionChange((current) =>
        same(current, selection) ? clearSelection() : current,
      )
      show({
        tone: 'success',
        title: t('itemsChanged', {
          count: patch.status === undefined ? count : toFinish,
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
  if (onBulkChange && done && toFinish > 0)
    actions.push(
      action('done', t('bulkDone'), 'CircleCheck', { status: done.id }),
    )
  if (
    onBulkChange &&
    owner &&
    owner.readOnly !== true &&
    (!rules || grants?.mine === true)
  )
    actions.push(
      action('mine', t('itemsAssignMe'), 'User', {
        values: new Map([[owner.id, idsValue([schema.people.me])]]),
      }),
    )
  if (count > 0 && rules?.actions) actions.push(...rules.actions(selection))
  const bulkBar: GridBulkBar = {
    label: t('bulkLabel'),
    moreLabel: t('bulkMore'),
    clearLabel: t('gridClearSelection'),
    countText:
      selection.mode === 'all' && selection.except.size === 0
        ? t('bulkAll', { count })
        : t('bulkSelected', { count }),
    busyText: busy ? t('itemsUpdating') : undefined,
    actions,
  }
  return { selection, onSelectionChange, bulkBar }
}
