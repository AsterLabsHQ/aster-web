import type { BoardList, BoardMove } from '@aster/board'
import { useMessages } from '@aster/i18n/work-items'
import { useOnScreen } from '@aster/platform'
import { useEffect, useState } from 'react'
import type { RecordChange, RecordPlacement, RecordRow } from '../record/api'
import type {
  WorkItem,
  WorkItemBoard,
  WorkItemChange,
  WorkItemRefusal,
  WorkItemSchema,
} from '../types'
import { useRefusalToast } from '../use-saves'
import {
  cardChanges,
  gainsCard,
  mostMoved,
  moveTargets,
  placementOf,
  replaceValue,
  type CardSave,
  type Origin,
} from './move'
import type { MovePrompt } from './move-dialog'
import type { RecordWindows } from './use-windows'

type Source = {
  list: RecordWindows
  schema: WorkItemSchema
  field: string
  projectId: string
  readOnly: boolean
  sorted: boolean
  shown: (row: RecordRow) => WorkItem
  save: (
    changes: readonly WorkItemChange[],
    rows: readonly RecordRow[],
    card: CardSave,
  ) => Promise<string | WorkItemRefusal | undefined>
  rank: (
    ids: readonly string[],
    placement: RecordPlacement,
  ) => Promise<string | undefined>
}

const cancelled = Symbol('cancelled')

export function useRecordBoard({
  list,
  schema,
  field,
  projectId,
  readOnly,
  sorted,
  shown,
  save,
  rank,
}: Source) {
  const t = useMessages()
  const present = useOnScreen()
  const report = useRefusalToast(t('itemsNotMoved'))
  const [prompt, setPrompt] = useState<MovePrompt>()
  const definition = schema.fields.find((one) => one.id === field)
  const columns = new Map(list.columns.map((column) => [column.id, column]))
  function origins(
    ids: readonly string[],
    from?: ReadonlyMap<string, BoardList>,
  ) {
    const result: Origin[] = []
    for (const id of ids) {
      const row = list.visible(id) ?? list.get(id)
      const source = from?.get(id) ?? list.cardAt(id)
      const column = source && columns.get(source.columnId)
      if (!row || !column) return []
      result.push({ row, from: column, value: shown(row).values.get(field) })
    }
    return result
  }
  useEffect(() => {
    if (!prompt) return
    return () => {
      if (prompt.kind === 'archive') prompt.answer(false)
      else prompt.answer(undefined)
    }
  }, [prompt, list.key, readOnly])
  async function proceed(move: BoardMove) {
    if (readOnly || prompt) return t('recordForbidden')
    const {
      cardIds,
      to: { columnId },
    } = move
    const to = columns.get(columnId)
    if (!to || cardIds.length === 0) return t('placeGone')
    const moving = origins(cardIds, move.from)
    const target = moveTargets(
      field,
      list.columns,
      moving,
      sorted,
      t,
    ).columns.get(columnId)
    if (target !== 'allowed') return target?.reason ?? t('recordForbidden')
    const { changes, forms, archiveIds } = cardChanges(moving, definition, to)
    const rows = moving.map(({ row }) => row)
    const revisions = new Map(rows.map(({ id, revision }) => [id, revision]))
    const steps = new Map<string, RecordChange>()
    if (archiveIds.length > 0) {
      const confirmed = await new Promise<boolean>((answer) => {
        setPrompt({ kind: 'archive', count: archiveIds.length, answer })
      })
      setPrompt(undefined)
      if (!confirmed || !present()) return cancelled
    }
    for (const recordId of forms) {
      const revision = revisions.get(recordId)
      const status = to.value
      if (revision === undefined || status === undefined) return t('stepMoved')
      const step = await new Promise<RecordChange | undefined>((answer) => {
        setPrompt({
          kind: 'step',
          place: { projectId, recordId },
          revision,
          to: status,
          answer,
        })
      })
      setPrompt(undefined)
      if (!step || !present()) return cancelled
      steps.set(recordId, step)
    }
    const reorder = changes.length === 0
    // Only a batch of workflow steps can include placement with a change of value.
    const placeable =
      field === 'status' &&
      changes.length === rows.length &&
      rows.every((row) => row.batchAllowed && row.actions.batchUpdate)
    const placement =
      !sorted && (reorder || placeable)
        ? await placementOf(move, to.count, (start, end) =>
            list.range(start, end, columnId),
          )
        : undefined
    if (!present()) return cancelled
    if (reorder) {
      if (!placement) return t('itemsStalePlace')
      return rank(cardIds, placement)
    }
    const result = await save(changes, rows, {
      placement,
      archiveIds,
      revisions,
      steps,
    })
    return typeof result === 'object' ? result.reason : result
  }
  const board: WorkItemBoard = {
    key: list.key,
    revision: list.revision,
    itemCount: list.total,
    columns: list.columns,
    field,
    sorted,
    readOnly,
    selectionLimit: { count: mostMoved, reason: t('itemsMoveLimit') },
    item: ({ columnId }, index) => {
      const row = list.item(index, columnId)
      return row && shown(row)
    },
    ids: async ({ columnId }, start, end) =>
      (await list.range(start, end, columnId)).map(({ id }) => id),
    locate: list.cardAt,
    onRangeChange: list.onCards,
    addsCard: (id, destination, source) => {
      const row = list.visible(id)
      const from = columns.get(source)
      const to = columns.get(destination)
      return row && from && to
        ? gainsCard(shown(row).values.get(field), from, to)
        : true
    },
    targets: (ids, _signal, from) =>
      Promise.resolve(
        moveTargets(field, list.columns, origins(ids, from), sorted, t),
      ),
    onMove: (move, settle) => {
      void proceed(move).then(
        (outcome) => {
          if (!present()) return
          settle(outcome === undefined ? 'accepted' : 'refused')
          if (typeof outcome === 'string') void report(Promise.resolve(outcome))
        },
        () => {
          if (!present()) return
          settle('refused')
          void report(Promise.resolve(t('recordFailed')))
        },
      )
    },
  }
  function preset(columnId: string | undefined) {
    const column = columnId === undefined ? undefined : columns.get(columnId)
    if (!definition || column?.addable !== true) return
    return {
      id: definition.id,
      value: replaceValue(definition, undefined, undefined, column.value),
    }
  }
  return { board, prompt, preset }
}
